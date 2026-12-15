import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import * as api from './index.js';
import {
    attachExecutionStream,
    createClient,
    createConversation,
    deleteConversation,
    downloadFile,
    getAgent,
    listAgents,
    login,
    uploadFile,
} from './index.js';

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
    it('exposes every operation selected for generation', () => {
        const exported = Object.keys(api);
        const names = operationNames(process.env.PUBLIC_ENDPOINTS_ONLY === 'true' ? isPublic : () => true);

        expect(new Set(names).size).toBe(names.length);
        expect(names.filter((name) => !exported.includes(name))).toEqual([]);
        if (process.env.PUBLIC_ENDPOINTS_ONLY !== 'true') {
            expect(names).toContain('listAgents');
            expect(names).toContain('login');
        }
        expect(exported).not.toContain('agentsListAgents');
        expect(exported).not.toContain('loginLogin');
    });

    it('includes non-public operations only when public-only filtering is disabled', () => {
        const exported = Object.keys(api);
        const publicNames = new Set(operationNames(isPublic));
        const internal = operationNames((operation) => !isPublic(operation)).filter((name) => !publicNames.has(name));

        if (process.env.PUBLIC_ENDPOINTS_ONLY === 'true') {
            expect(internal.filter((name) => exported.includes(name))).toEqual([]);
        } else {
            expect(internal.filter((name) => !exported.includes(name))).toEqual([]);
        }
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
        const client = createTestClient(fetch);
        client.setConfig({ auth: 'secret-token' });

        const { data } = await login({
            client,
            body: { username: 'user@example.com', password: 'p4ss' },
        });

        const request = fetch.mock.calls[0][0] as unknown as Request;
        expect(request.url).toBe('https://api.example.com/api/v1/login/access-token');
        expect(request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
        expect(request.headers.get('Authorization')).toBeNull();
        expect(new URLSearchParams(await request.text()).get('username')).toBe('user@example.com');
        expect(data?.access_token).toBe('access');
    });

    it('serializes query parameters and omits null values', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ agents: [], total_count: 0 }));
        await listAgents({
            client: createTestClient(fetch),
            query: { skip: 0, limit: 10, search: 'a & b', status: null },
        });

        const request = fetch.mock.calls[0][0] as Request;
        const url = new URL(request.url);
        expect(url.pathname).toBe('/api/v1/agents/');
        expect([...url.searchParams.entries()]).toEqual([
            ['skip', '0'],
            ['limit', '10'],
            ['search', 'a & b'],
        ]);
    });

    it('sends JSON bodies and parses created resources', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 21 }, { status: 201 }));
        const body = { agent_id: 7, subject: 'Campaign', context: { report_id: 4 } };
        const { data, response } = await createConversation({ client: createTestClient(fetch), body });

        const request = fetch.mock.calls[0][0] as Request;
        expect(request.method).toBe('POST');
        expect(request.url).toBe('https://api.example.com/api/v1/conversations/');
        expect(request.headers.get('Content-Type')).toBe('application/json');
        expect(await request.json()).toEqual(body);
        expect(response?.status).toBe(201);
        expect(data).toEqual({ id: 21 });
    });

    it('uploads files using multipart form data', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ id: 'file-1' }, { status: 201 }));
        const file = new File(['report content'], 'report.txt', { type: 'text/plain' });
        await uploadFile({ client: createTestClient(fetch), path: { conversation_id: 12 }, body: { file } });

        const request = fetch.mock.calls[0][0] as Request;
        expect(request.url).toBe('https://api.example.com/api/v1/conversations/12/files/');
        expect(request.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/);
        const uploaded = (await request.formData()).get('file');
        expect(uploaded).toBeInstanceOf(File);
        expect((uploaded as File).name).toBe('report.txt');
        expect(await (uploaded as File).text()).toBe('report content');
    });

    it('encodes path parameters and handles empty responses', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 204 }));
        const client = createTestClient(fetch);

        await downloadFile({ client, path: { conversation_id: 12, file_id: 'a/b ?' } });
        const request = fetch.mock.calls[0][0] as Request;
        expect(request.url).toBe('https://api.example.com/api/v1/conversations/12/files/a%2Fb%20%3F');

        const result = await deleteConversation({ client, path: { conversation_id: 12 } });
        expect(result.response?.status).toBe(204);
        expect(result.error).toBeUndefined();
    });

    it('returns HTTP errors by default and throws them when requested', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ detail: 'Not found' }, { status: 404 }));
        const client = createTestClient(fetch);
        const options = { client, path: { agent_id: 99 } };

        const result = await getAgent(options);
        expect(result.response?.status).toBe(404);
        expect(result.error).toEqual({ detail: 'Not found' });
        expect(result.data).toBeUndefined();
        await expect(getAgent({ ...options, throwOnError: true })).rejects.toEqual({ detail: 'Not found' });
    });

    it('propagates network errors when configured to throw', async () => {
        const error = new Error('Network unavailable');
        const fetch = vi.fn<typeof globalThis.fetch>(async () => {
            throw error;
        });
        const client = createTestClient(fetch);
        const options = { client, path: { agent_id: 42 } };

        expect((await getAgent(options)).error).toBe(error);
        await expect(getAgent({ ...options, throwOnError: true })).rejects.toBe(error);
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

    it('sends the last event ID and reports event metadata', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(
            async () => new Response('id: 18\nevent: step\ndata: {"step":2}\n\n', { headers: { 'Content-Type': 'text/event-stream' } }),
        );
        const onSseEvent = vi.fn();
        const client = createTestClient(fetch);
        client.setConfig({ auth: 'secret-token' });
        const { stream } = await attachExecutionStream({
            client,
            path: { execution_id: 7 },
            headers: { 'Last-Event-ID': '17' },
            onSseEvent,
        });

        const events: unknown[] = [];
        for await (const event of stream) events.push(event);

        const request = fetch.mock.calls[0][0] as Request;
        expect(request.headers.get('Last-Event-ID')).toBe('17');
        expect(request.headers.get('Authorization')).toBe('Bearer secret-token');
        expect(events).toEqual([{ step: 2 }]);
        expect(onSseEvent).toHaveBeenCalledWith({ data: { step: 2 }, event: 'step', id: '18', retry: 3000 });
    });
});
