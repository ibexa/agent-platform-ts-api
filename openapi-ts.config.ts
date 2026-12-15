import { defineConfig } from '@hey-api/openapi-ts';

const publicEndpointsOnly = process.env.PUBLIC_ENDPOINTS_ONLY;
if (publicEndpointsOnly !== undefined && publicEndpointsOnly !== 'true' && publicEndpointsOnly !== 'false') {
    throw new Error('PUBLIC_ENDPOINTS_ONLY must be either "true" or "false"');
}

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
    ...(publicEndpointsOnly === 'true'
        ? {
              parser: {
                  filters: {
                      tags: {
                          include: ['public'],
                      },
                  },
              },
          }
        : {}),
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
