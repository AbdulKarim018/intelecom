# Intelecom

A TypeScript monorepo managed by Bun. Install Bun and Node.js (22.12 or newer) to run the Cloudflare CLI.

| Workspace           | Purpose                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `apps/server`       | Hono API running on Cloudflare Workers                               |
| `apps/web`          | React dashboard for competitor price tracking                        |
| `packages/api`      | Shared oRPC contract, Zod schemas, and typed client                  |
| `packages/platform` | Server-side environment validation and Drizzle ORM for Cloudflare D1 |

## Local development

```sh
bun install
bun run db:migrate:local
bun run dev:local
```

The Cloudflare CLI serves the Worker at `http://localhost:8787` and creates a local D1 database for the `DB` binding. `GET /health` checks whether the Worker is running. The typed oRPC `health.check` procedure also runs a Drizzle query against D1. `dev:local` runs the API, D1, and queues locally. Workers AI requires Cloudflare authentication. To connect it, authenticate with `cf auth login`, then run `bun run dev`. The browser binding connects to Cloudflare Browser Rendering in this mode. [Cloudflare local development](https://developers.cloudflare.com/workers/local-development/)

Start the dashboard from a second terminal.

```sh
bun run dev:web
```

Open [the dashboard](http://localhost:5173) to manage competitors and tracked product URLs, inspect variant prices and scrape status, review alerts, and update tracking defaults. If the initial API connection fails, the dashboard opens a read-only preview with labeled sample prices.

Vite proxies `/rpc` and `/api` to the local Worker at `http://localhost:8787`. Set `API_ORIGIN` when starting the web dev server to use a different Worker. The dashboard's forms write to the configured Worker.

### Frontend structure

The dashboard source lives in `apps/web/src`.

| Path | Responsibility |
| --- | --- |
| `app.tsx` | Route selection, workspace actions, and dialogs |
| `pages/` | Overview, products, product detail, competitors, alerts, and settings |
| `components/` | App shell, shared UI, product table, price chart, and job status |
| `components/forms/` | Product and competitor forms, editor dialog, and shared fields |
| `hooks/` | Workspace connection state and asynchronous data loading |
| `lib/` | Typed API client, response types, loaders, routes, and display helpers |
| `data/preview.ts` | Sample workspace and price history |
| `styles.css` | Dashboard tokens, component styles, and responsive layouts |

## API reference

With the Worker running, open [the interactive Scalar docs](http://localhost:8787/api/docs) or fetch the [OpenAPI JSON](http://localhost:8787/api/openapi.json). The reference is generated from the oRPC contract and can call `GET /api/health`, which runs the same database check as the typed RPC client. [oRPC OpenAPI Reference Plugin](https://v1.orpc.dev/docs/openapi/plugins/openapi-reference)

## Price tracking

Run `bun run seed:samples` while the server is running to add the four supplied URLs under Kidzify Toys, Imtiaz, Kababjees Fried Chicken, and Chase Value. Re-running the seed reuses existing records. Set `API_ORIGIN` to target a different development server.

Create a competitor, then add product URLs using `competitors.create` and `products.create`. The URL must match the competitor hostname. A product creates its initial queue job automatically. `products.refresh` returns its active job or creates a manual job. Competitor refresh accepts `limit` and `offset`, returning `hasMore` for the next batch. Set `active: false` to archive/pause a product or competitor while retaining history.

The queue consumer tries fetched JSON-LD, rendered JSON-LD, then Workers AI over cleaned rendered markup. Each observed variant stores its own name, attributes, images, prices, availability, and provenance. AI prices require an exact supporting page excerpt. Missing fields stay unknown. Variant discovery uses page data, including embedded variant JSON. Coverage remains partial/unknown when the page cannot establish a complete inventory. Storefront prices use the site's default location/session.

`products.get` returns variants and freshness. `jobs.get` exposes progress, attempt diagnostics, and failures. `variants.history` returns immutable observations with pagination and optional Unix-millisecond date bounds. `variants.daily` accepts required `from`/`to` bounds up to 366 days and returns UTC daily min/max/last prices, availability, and observation counts, separated by currency. Missing days have no generated points.

The default scrape interval is 1,440 minutes. Change `settings.intervalMinutes`, or set `products.update.intervalMinutes` for an override. Intervals range from 60 to 43,200 minutes. Null clears a product override. The five-minute cron dispatches up to 100 due products per invocation, recovers interrupted jobs, and republishes pending messages. New recurring checks are staggered. Manual refresh preserves the recurring schedule. Local cron is triggered manually with `curl http://localhost:8787/cdn-cgi/local/scheduled`.

Alerts are stored in D1. A price increase or decrease strictly above 5% triggers one alert per variant observation, comparing with the preceding successful priced observation in the same currency. Configure `settings.alertThreshold` and `settings.alertsEnabled`, or override `products.update.alertThreshold`. First observations, currency changes, and zero-price baselines establish a baseline. The dashboard inbox uses `alerts.list` and `alerts.read`.

Cloudflare resources are declared in `apps/server/cloudflare.config.ts`. The `cf` CLI uses the installed Wrangler bundler. The Worker consumes `intelecom-scrapes` and its dead-letter queue, with one message per batch, one concurrent consumer, and up to three retries. Each browser fallback waits 11 seconds before its Quick Action, keeping this queue within the free-tier limit of one request per 10 seconds. The free-tier daily browser allowance is 10 minutes, shared across the Cloudflare account. Other applications using the same account can consume that allowance and request capacity. [Cloudflare Browser Run limits](https://developers.cloudflare.com/browser-run/limits/)

Apply the generated D1 migrations before using the tracking endpoints. Live Browser Rendering and AI verification requires an authenticated Cloudflare account. Local fixture checks do not call these services.

## Database

Use `createDatabase(env.DB)` from `@intelecom/platform` to query D1 from Worker code. Define and export tables in `packages/platform/src/schema.ts`. After changing the schema, generate SQL with Drizzle Kit and apply it to local D1 with `cf`. [Drizzle Kit migration generation](https://orm.drizzle.team/docs/drizzle-kit-generate) · [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)

```sh
bun run db:generate
bun run db:migrate:local
```

Commit the generated SQL and migration metadata in `packages/platform/migrations` together.

The development mode uses a fixed local database ID, with state stored under `apps/server/.wrangler/state`. The local migration script passes this ID, the same storage path, and the Drizzle migrations directory explicitly to `cf d1 migrations apply`. Production uses the separate `intelecom-db` D1 database pinned in `cloudflare.config.ts`.

## Production deployment

The dashboard is hosted at [intelecom.abdkrm.dev](https://intelecom.abdkrm.dev). The `intelecom-server` Worker serves its static assets alongside the API. The API is also available at [intelecom-api.abdkrm.dev](https://intelecom-api.abdkrm.dev/api/health). Open the [production API docs](https://intelecom-api.abdkrm.dev/api/docs) to explore the contract.

Run this from the repository root after authenticating with `cf auth login`.

```sh
bun run deploy
```

The deploy script builds the dashboard, applies pending production D1 migrations, then builds and deploys the Worker, static assets, custom domains, cron trigger, and queue consumers. Local D1 data stays local. Production uses its own database.

Build the web app alone with `bun run build:web`, or build the full application with `bun run build`. In production, `cloudflare.config.ts` sends `/rpc`, `/api`, and `/health` requests to the Worker. The companion `apps/server/wrangler.config.ts` supplies the static asset build directory, `apps/web/dist`, to the underlying bundler. Runtime resources and routing remain in `cloudflare.config.ts`. The dashboard uses same-origin RPC requests. Development mode uses the separate Vite dev server.

### GitHub automatic deployments

Commit and push the project files, including `bun.lock` and the Drizzle migrations, to `AbdulKarim018/intelecom`. Then open Cloudflare Dashboard → Workers & Pages → `intelecom-server` → Settings → Builds and connect that GitHub repository. Install and authorize the Cloudflare Workers & Pages GitHub app when prompted. [GitHub integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)

Use these build settings.

| Setting           | Value                                      |
| ----------------- | ------------------------------------------ |
| Production branch | `main`                                     |
| Root directory    | Repository root (`/`)                      |
| Build command     | `bun run typecheck`                        |
| Deploy command    | `bun run deploy`                           |
| Preview builds    | Disabled for this initial production setup |

Dependencies install automatically using `bun.lock`. The root `packageManager` field pins the Bun version. Keep the root directory at the repository root so Bun can resolve all workspaces. [Build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)

The build API token also needs **D1 Edit** for migrations and **Queues Edit** for queue deployment, alongside the generated token's Workers deployment permissions. Scope these permissions to the Abdul Karim account. Edit the token under My Profile → API Tokens and select it under the Worker's build settings. Workers Builds supplies the selected token to the build. [Build configuration and token permissions](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

Once connected with these settings, each push to `main` runs the type check, builds the dashboard, applies pending migrations, and deploys the full application. Configure separate resources before enabling preview deployments.

Automated API clients should send a descriptive `User-Agent`, such as `intelecom-client/1.0`. Cloudflare's default Browser Integrity Check can reject default Python `urllib` requests with error 1010. [Browser Integrity Check](https://developers.cloudflare.com/waf/tools/browser-integrity-check/)

## Checks

```sh
bun run typecheck
bun run build
bun run build:web
```

The dev and type-check commands generate `.cloudflare/types/index.d.ts` from `apps/server/cloudflare.config.ts`. `bun run build` builds the dashboard and creates the deployable Worker and static assets under `apps/server/.cloudflare/output/v1`. Use `bun run deploy` from the repository root to apply migrations and deploy it. [Cloudflare project commands](https://developers.cloudflare.com/cf/projects/)
