import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
});

describe('OpenAPI generation configuration', () => {
    it.each([undefined, 'false'])('includes all operations when PUBLIC_ENDPOINTS_ONLY is %s', async (value) => {
        vi.stubEnv('PUBLIC_ENDPOINTS_ONLY', value);
        const { default: config } = await import('../openapi-ts.config.js');

        expect((await config).parser?.filters?.tags).toBeUndefined();
    });

    it('filters operations by the public tag when PUBLIC_ENDPOINTS_ONLY is true', async () => {
        vi.stubEnv('PUBLIC_ENDPOINTS_ONLY', 'true');
        const { default: config } = await import('../openapi-ts.config.js');

        expect((await config).parser?.filters?.tags).toEqual({ include: ['public'] });
    });

    it('rejects invalid PUBLIC_ENDPOINTS_ONLY values', async () => {
        vi.stubEnv('PUBLIC_ENDPOINTS_ONLY', 'yes');

        await expect(import('../openapi-ts.config.js')).rejects.toThrow('PUBLIC_ENDPOINTS_ONLY must be either "true" or "false"');
    });
});
