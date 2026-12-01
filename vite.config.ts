/// <reference types="vitest/config" />
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

const outDir = path.resolve(import.meta.dirname, 'dist');
const cjsOutDir = path.join(outDir, 'cjs');

export default defineConfig({
    plugins: [
        dts({
            tsconfigPath: 'tsconfig.build.json',
            entryRoot: 'lib',
            // Mirror the declarations next to the CommonJS bundle, so `require` consumers get CommonJS typings.
            afterBuild: async (emittedFiles) => {
                for (const [file, content] of emittedFiles) {
                    const target = path.join(cjsOutDir, path.relative(outDir, file));
                    await mkdir(path.dirname(target), { recursive: true });
                    await writeFile(target, content);
                }
                await writeFile(path.join(cjsOutDir, 'package.json'), `${JSON.stringify({ type: 'commonjs' }, null, 4)}\n`);
            },
        }),
    ],
    build: {
        lib: {
            entry: 'lib/index.ts',
            fileName: (format) => (format === 'cjs' ? 'cjs/index.js' : 'index.js'),
            formats: ['es', 'cjs'],
        },
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: true,
    },
    test: {
        environment: 'node',
        include: ['lib/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            include: ['lib/**/*.ts'],
            exclude: ['lib/**/*.test.ts'],
            reporter: ['text', 'html', 'lcov'],
        },
    },
});
