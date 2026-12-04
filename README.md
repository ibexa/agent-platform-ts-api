# Ibexa Agentic Marketing Platform API

TypeScript client for the Ibexa Agentic Marketing Platform REST API.

The client is generated with [`@hey-api/openapi-ts`](https://heyapi.dev/) from the
[OpenAPI specification](https://api.ibexa.ai/api/v1/openapi.json). It includes only the operations tagged as `public`.

## Installation

The package is published to [GitHub Packages](https://github.com/ibexa/agent-platform-ts-api/packages).
To install it, point the `@ibexa` scope at the GitHub npm registry in your project's `.npmrc`:

```ini
@ibexa:registry=https://npm.pkg.github.com
```

Then install the package:

```bash
npm install @ibexa/agent-platform-api
```

The package ships ES module and CommonJS builds, along with TypeScript declarations. It uses the global `fetch` API, so it works
in browsers and in Node.js 20 or later.

## Getting started

Each API operation is a standalone function named after its operation ID without the group prefix, for example `listAgents` or
`createConversation`. Request and response types retain the group prefix, for example `AgentsListAgentsResponse`.

```ts
import { client, listAgents, login } from '@ibexa/agent-platform-api';

client.setConfig({ baseUrl: 'https://api.ibexa.ai' });

const { data: tokens } = await login({
    body: { username: 'user@example.com', password: 'secret' },
    throwOnError: true,
});

// The token is sent as `Authorization: Bearer <token>` to endpoints that require authentication.
client.setConfig({ auth: () => tokens.access_token });

const { data: agents } = await listAgents({ throwOnError: true });
for (const agent of agents.agents) {
    console.log(agent.id, agent.name);
}
```

Set `baseUrl` to your deployment's origin, without `/api/v1`.

### Error handling

By default, a call resolves to `{ data, error, request, response }` and doesn't throw on HTTP errors.
Pass `throwOnError: true` to reject the promise instead.

### Multiple clients

The functions use the shared `client` instance by default. To talk to several deployments, or to use separate credentials,
create dedicated instances and pass them to each call:

```ts
import { createClient, readUserMe } from '@ibexa/agent-platform-api';

const tenantClient = createClient({ baseUrl: 'https://api.ibexa.ai', auth: () => getAccessToken() });

const { data: me } = await readUserMe({ client: tenantClient });
```

### Streaming

Streaming endpoints, such as `sendMessageStream`, `attachMessageStream` and
`attachExecutionStream`, return server-sent events as an async iterable.
Each event yields its decoded JSON payload:

```ts
import { attachExecutionStream } from '@ibexa/agent-platform-api';

const { stream } = await attachExecutionStream({ path: { execution_id: 42 } });
for await (const event of stream) {
    console.log(event);
}
```

For all client options, see the [`@hey-api/client-fetch` documentation](https://heyapi.dev/openapi-ts/clients/fetch).

## Development

Requirements: Node.js 22.18 or later and npm.

```bash
npm install
npm run build         # Type check and build the package into dist/
npm test              # Run unit tests with Vitest
npm run test:coverage # Run tests with V8 coverage
npm run cs:check      # Run Prettier, ESLint and tsc checks
npm run cs:fix        # Fix code style issues
```

Coverage includes the generated client and is reported without a minimum threshold.
The HTML report is available at `coverage/index.html`.

### Project structure

- `openapi/openapi.json`: snapshot of the OpenAPI specification that the client is generated from.
- `openapi-ts.config.ts`: `@hey-api/openapi-ts` configuration, including the `public` tag filter.
- `lib/client/`: generated client. Don't edit these files manually, regenerate them instead.
- `lib/index.ts`: package entry point.

### Updating the client

To regenerate the client from the latest specification, run the **Update API client** workflow from the
[Actions](https://github.com/ibexa/agent-platform-ts-api/actions/workflows/update-client.yaml) tab.
You can provide a different specification URL when you trigger it.
The workflow fetches the specification, regenerates the client, runs the checks, and opens a pull request with the changes.

To update the client locally, run:

```bash
npm run update                                  # Fetch the specification and regenerate the client
npm run openapi:fetch -- https://example.com/openapi.json   # Fetch the specification from a different URL
npm run generate                                # Regenerate the client from openapi/openapi.json
```

### Publishing

The **Publish to GitHub Packages** workflow builds and publishes the package when a GitHub release is published.
Before creating the release tag, update the version with `npm version <version> --no-git-tag-version` and commit
both `package.json` and `package-lock.json`. The release tag must point to that commit and match the `version` in
`package.json`, with an optional `v` prefix.

If a release tag points to an earlier commit, rerunning its failed job will still use that earlier commit.
Create a new release with a matching tag on the corrected commit, or manually trigger the workflow on a branch
containing the corrected commit after verifying its contents and package version. Manual runs publish the selected
branch's package version without checking a release tag; the original release tag and source archive remain unchanged.

## COPYRIGHT

Copyright (C) 1999-2026 Ibexa AS (formerly eZ Systems AS). All rights reserved.

## LICENSE

This source code is available under the GNU General Public License, version 2.
For the full license text, see the [LICENSE](LICENSE) file.
