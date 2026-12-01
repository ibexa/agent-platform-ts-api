import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import * as api from './index.js';
import { attachExecutionStream, createClient, getAgent, login } from './index.js';

type Operation = { operationId?: string; tags?: string[] };
type Spec = { paths: Record<string, Record<string, Operation>> };

const spec: Spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

const toSdkName = (operationId: string): string =>
    operationId
        .replace(/^.*-/, '')
        .split('_')
        .reduce((name, part, index) => name + (index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)), '');

const operationNames = (predicate: (operation: Operation) => boolean): string[] =>
    Object.values(spec.paths).flatMap((methods) =>
        Object.entries(methods)
            .filter(([method, operation]) => HTTP_METHODS.includes(method) && predicate(operation))
            .map(([, operation]) => toSdkName(operation.operationId ?? '')),
    );

const isPublic = (operation: Operation): boolean => operation.tags?.includes('public') ?? false;

const createTestClient = (fetch: typeof globalThis.fetch) => createClient({ baseUrl: 'https://api.example.com', fetch });

describe('generated SDK', () => {
    it('exposes every operation tagged as public', () => {
        const exported = Object.keys(api);
        const names = operationNames(isPublic);

        expect(names).toContain('listAgents');
        expect(names).toContain('login');
        expect(new Set(names).size).toBe(names.length);
        expect(names.filter((name) => !exported.includes(name))).toEqual([]);
        expect(exported).not.toContain('agentsListAgents');
        expect(exported).not.toContain('loginLogin');
    });

    it('does not expose operations without the public tag', () => {
        const exported = Object.keys(api);
        const publicNames = new Set(operationNames(isPublic));
        const internal = operationNames((operation) => !isPublic(operation)).filter((name) => !publicNames.has(name));

        expect(internal.length).toBeGreaterThan(0);
        expect(internal.filter((name) => exported.includes(name))).toEqual([]);
    });

    it('sends authenticated requests with path parameters', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 42, name: 'Writer' }));
        const client = createTestClient(fetch);
        client.setConfig({ auth: 'secret-token' });

        const { data } = await getAgent({ client, path: { agent_id: 42 } });

        const request = fetch.mock.calls[0][0] as unknown as Request;
        expect(request.method).toBe('GET');
        expect(request.url).toBe('https://api.example.com/api/v1/agents/42');
        expect(request.headers.get('Authorization')).toBe('Bearer secret-token');
        expect(data).toEqual({ id: 42, name: 'Writer' });
    });

    it('sends login credentials as form data', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ access_token: 'access', token_type: 'bearer' }));

        const { data } = await login({
            client: createTestClient(fetch),
            body: { username: 'user@example.com', password: 'p4ss' },
        });

        const request = fetch.mock.calls[0][0] as unknown as Request;
        expect(request.url).toBe('https://api.example.com/api/v1/login/access-token');
        expect(request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
        expect(new URLSearchParams(await request.text()).get('username')).toBe('user@example.com');
        expect(data?.access_token).toBe('access');
    });

    it('streams server-sent events', async () => {
        const body = 'event: step\ndata: {"step":1}\n\nevent: done\ndata: {"status":"SUCCESS"}\n\n';
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));

        const { stream } = await attachExecutionStream({
            client: createTestClient(fetch),
            path: { execution_id: 7 },
            sseMaxRetryAttempts: 0,
        });

        const events: unknown[] = [];
        for await (const event of stream) {
            events.push(event);
        }

        const request = fetch.mock.calls[0][0] as unknown as Request;
        expect(request.url).toBe('https://api.example.com/api/v1/executions/7/stream');
        expect(events).toEqual([{ step: 1 }, { status: 'SUCCESS' }]);
    });
});
