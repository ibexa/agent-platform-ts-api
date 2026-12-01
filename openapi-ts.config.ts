import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
    input: './openapi/openapi.json',
    output: {
        path: './lib/client',
        // Explicit extensions keep the emitted declarations usable with `moduleResolution: nodenext`.
        module: {
            extension: '.js',
        },
        postProcess: ['prettier'],
    },
    parser: {
        filters: {
            tags: {
                include: ['public'],
            },
        },
    },
    plugins: [
        '@hey-api/client-fetch',
        '@hey-api/typescript',
        {
            name: '@hey-api/sdk',
            operations: {
                methodName: (name) => name.replace(/^.*-/, ''),
            },
        },
    ],
});
