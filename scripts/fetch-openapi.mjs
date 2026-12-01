import { writeFile } from 'node:fs/promises';

const DEFAULT_URL = 'https://api.ibexa.ai/api/v1/openapi.json';
const OUTPUT = new URL('../openapi/openapi.json', import.meta.url);

const url = process.argv[2] || process.env.OPENAPI_URL || DEFAULT_URL;

const response = await fetch(url, { headers: { Accept: 'application/json' } });
if (!response.ok) {
    throw new Error(`Failed to fetch OpenAPI specification from ${url}: ${response.status} ${response.statusText}`);
}

const spec = await response.json();
if (typeof spec.openapi !== 'string' || typeof spec.paths !== 'object') {
    throw new Error(`Response from ${url} is not an OpenAPI document`);
}

await writeFile(OUTPUT, `${JSON.stringify(spec, null, 2)}\n`);
console.log(`Saved OpenAPI ${spec.openapi} specification "${spec.info?.title}" ${spec.info?.version} from ${url}`);
