# Working on Intelecom

These instructions apply to the entire repository. Read `README.md` for setup and operational details, then inspect the relevant code before editing. Keep this file current when architecture, commands, or project decisions change.

## Product and scope

Intelecom is a competitor price tracking tool. Users group product URLs by competitor, collect product and variant data asynchronously, view price history, and receive stored price movement alerts.

- `apps/web` is the React dashboard. It uses the typed client, a Vite proxy during development, and same-origin API routes in production. The existing Worker serves the production static assets.
- Authentication is intentionally deferred. Add it when requested.
- Images currently remain external source URLs stored in product snapshots. R2 image storage was discussed and explicitly deferred. Add it when requested.
- Alerts live in D1 and are exposed through the API and dashboard inbox. Email, messaging, and push delivery are future work.
- Keep the implementation simple and consistent with the existing stack. Avoid unrelated refactors, new infrastructure, or speculative abstractions.

## Repository map

| Path | Responsibility |
| --- | --- |
| `apps/server/src/index.ts` | Hono application, oRPC/OpenAPI mounting, Worker fetch/queue/cron handlers |
| `apps/server/src/router.ts` | Contract implementations and API database operations |
| `apps/server/src/tracking.ts` | Scheduling, job dispatch, queue consumption, persistence, alerts |
| `apps/server/src/scraping/` | URL validation, structured extraction, browser/AI fallbacks, money helpers |
| `apps/server/cloudflare.config.ts` | Cloudflare resources, bindings, domain, and triggers |
| `apps/server/wrangler.config.ts` | Bundler asset directory, enabled outside development mode |
| `apps/server/tests/` | Focused Bun tests and representative HTML fixtures |
| `apps/web` | React dashboard for products, competitors, prices, alerts, and settings |
| `apps/web/src/pages/` | Individual dashboard screens |
| `apps/web/src/components/` | Shared UI, shell, chart, tables, job status, and forms |
| `apps/web/src/hooks/` | Workspace state and asynchronous data hooks |
| `apps/web/src/lib/` | Typed API access, loaders, routes, formatting, and product helpers |
| `apps/web/src/data/preview.ts` | Illustrative preview data |
| `packages/api/src/contract.ts` | Shared oRPC contract and HTTP routes |
| `packages/api/src/models.ts` | Shared Zod schemas and inferred types |
| `packages/api/src/client.ts` | Typed client through `createApiClient` |
| `packages/platform/src/` | Drizzle database access, schema, and server environment validation |
| `packages/platform/migrations/` | Generated SQL migrations and Drizzle metadata |
| `scripts/seed-samples.ts` | Idempotent sample creation through the API |

## Stack and conventions

- Use Bun workspaces and the version pinned by the root `packageManager` field. Commit `bun.lock` with dependency changes. Use `workspace:*` for internal dependencies.
- Write strict TypeScript with ESM imports. Follow the existing two-space indentation, double quotes, semicolons, and `import type` usage.
- The server runs on Cloudflare Workers with Hono. Bun is the development/package runtime. Use Worker-compatible APIs in deployed code.
- Use Drizzle for database access and Zod for validated boundaries. Keep SQL fragments parameterized when raw SQL is needed for atomic writes or aggregation.
- Keep `@intelecom/api` safe for browser imports. Database code, credentials, and server bindings belong in `@intelecom/platform` or the server.
- Use the project `cf` CLI and `cloudflare.config.ts`. Wrangler remains an underlying bundler dependency. Keep the migrated configuration as the source of truth.
- Run the `cf` executable under Node, as the existing scripts do. Avoid forcing its execution through Bun's runtime.
- Generate Worker binding types with `bun run --cwd apps/server cf-typegen`. The generated `.cloudflare/types/index.d.ts` is ignored and should not be edited manually.

## API changes

- Start with shared Zod models and the oRPC contract, then implement the handler in `router.ts` and update callers as needed. Preserve type safety across the web client and server.
- Keep RPC under `/rpc`, OpenAPI endpoints under `/api`, Scalar docs at `/api/docs`, and the generated specification at `/api/openapi.json`.
- `/health` checks the Worker. `/api/health` and typed `health.check` also query D1.
- Use contract errors such as `NOT_FOUND`, `CONFLICT`, and `BAD_REQUEST` for expected failures. Keep pagination and nullable override semantics consistent.
- Product creation queues an initial scrape when the product and competitor are active. Manual refresh reuses an active job. Competitor refresh is paginated and only queues active products.
- Scraping belongs in queue consumers. Request handlers should return after creating or dispatching work.

## Scraping and data correctness

1. Fetch the product page and extract JSON-LD and supported embedded variant data.
2. If the result needs enrichment, use Cloudflare Browser Rendering and extract structured data from the rendered HTML.
3. If still needed, clean the rendered markup and use Workers AI, then validate its response with Zod.

- Stop once a usable result is available. Preserve stage diagnostics, failures, provenance, and partial/unknown coverage.
- Treat scraped markup as untrusted data. Preserve public URL checks, redirect restrictions, timeouts, response size limits, and competitor hostname validation.
- AI prices require an exact supporting excerpt from the rendered markup that contains the claimed amount. Keep unknown fields null/unknown and avoid inventing stock, prices, variants, or currency.
- Track variants with stable identities and their own images, attributes, prices, and availability. A page without an explicit complete variant inventory must retain uncertain coverage.
- Keep API prices as decimal strings and persisted comparable amounts as integer minor units. Reuse `scraping/money.ts`; locale display precision is not the accounting exponent. PKR uses two decimal places here.
- Storefront results reflect the site's default location/session. Do not imply location-independent pricing.

## History, queues, and scheduling

- Preserve immutable observations. A successful scrape appends history and updates the latest variant snapshot. Pausing products or competitors retains historical data.
- Keep daily chart aggregation in UTC, currencies separated, and missing days absent. API date bounds and persisted timestamps use Unix milliseconds.
- Preserve queue idempotency, the single active job constraint per product, lease ownership checks, bounded retries/backoff, dead-letter handling, and recovery of interrupted work.
- Keep observation, alert, variant, and job completion writes atomic using the existing guarded D1 batch pattern. Duplicate queue deliveries must not duplicate history or alerts.
- Default tracking interval is 1,440 minutes. Global and per-product intervals are configurable from 60 to 43,200 minutes; null clears a product override.
- The five-minute cron dispatches due products and recovers pending/interrupted jobs. It does not scrape every product every five minutes. Manual refresh preserves the recurring schedule.
- Alerts compare consecutive successful priced observations for the same variant and currency. The absolute change must be strictly above the configured threshold, default 5%. First observations, currency changes, and zero baselines establish a baseline.
- Preserve the current free-tier pacing: the main scrape queue has batch size 1 and concurrency 1, and each Browser Rendering Quick Action waits 11 seconds before execution. Check current Cloudflare quotas before changing this. Browser usage is shared across the account.

## Commands and verification

Run these from the repository root unless stated otherwise.

| Command | Purpose |
| --- | --- |
| `bun install` | Install workspace dependencies |
| `bun run db:migrate:local` | Apply migrations to local D1 |
| `bun run dev:local` | Start the local Worker, D1, and queues |
| `bun run dev:web` | Start the dashboard and proxy requests to the local Worker |
| `bun run dev` | Develop with the remote browser binding; Cloudflare authentication is needed |
| `bun run seed:samples` | Add the four sample URLs through the API; defaults to localhost |
| `bun run typecheck` | Generate binding types and check workspace TypeScript |
| `bun run test` | Run the focused Bun tests |
| `bun run build` | Build the dashboard and Worker without deploying |
| `bun run build:web` | Build the web dashboard into `apps/web/dist` |
| `bun run db:generate` | Generate Drizzle migrations after schema changes |
| `bun run deploy` | Build the dashboard, apply production migrations, and deploy assets, Worker, domains, and triggers |

**Keep testing light, as explicitly requested by the user.** Use the smallest meaningful verification for the change. Run typecheck for TypeScript changes, relevant fixture tests for extraction/money changes, and a build for Worker/config/bundling changes. Documentation-only changes need a content review, not an application test run. Avoid exhaustive suites, repeated checks without a new reason, or live scraping as routine validation.

Existing fixtures cover Kidzify Toys, Imtiaz, Kababjees Fried Chicken, and Chase Value. Mock browser/AI providers for routine tests. Browser Rendering and Workers AI are remote services and consume account quotas. `dev:local` does not provide a local Workers AI model.

When asked to test through the API, use the typed client or documented HTTP endpoints and inspect the asynchronous job result. The seed script accepts `API_ORIGIN` for an explicitly selected target and reuses existing competitors/products. Use a descriptive User-Agent for automated HTTP clients because default Python urllib requests can encounter Cloudflare error 1010.

## Database and deployment

- Make schema changes in `packages/platform/src/schema.ts`, generate a new migration, and commit both SQL and metadata. Preserve applied migrations and existing history.
- Development uses a fixed local D1 identity. Production uses a separate pinned database ID in `cloudflare.config.ts`. Keep these identities and migration targets consistent.
- Local state is under `apps/server/.wrangler/state`. Keep the existing persist path and local database intact during config changes. The CLI manages the internal `v3` directory.
- `bun run deploy` modifies production. Use it when deployment is part of the authorized task; routine verification uses typecheck/build/local checks.
- Production Worker is `intelecom-server`, D1 is `intelecom-db`, and queues are `intelecom-scrapes` and `intelecom-scrapes-dead`. API origin is `https://intelecom-api.abdkrm.dev`.
- Dashboard origin is `https://intelecom.abdkrm.dev`. Production static assets come from `apps/web/dist`, with API/RPC/health paths routed to the Worker. Development mode keeps Vite separate.
- Resource IDs are in the Cloudflare config and migration scripts. Avoid duplicating them elsewhere. Keep credentials out of source and output.
- GitHub auto-deploy setup is documented in `README.md`. Its intended settings are repository root `/`, branch `main`, build command `bun run typecheck`, and deploy command `bun run deploy`. Check actual integration status before claiming it is connected.
- Keep `.env*`, `.dev.vars*`, `.wrangler/`, `.cloudflare/`, and build output ignored. Example environment files may be committed without secrets.

## Communication and handoff

- Match the user's conversational Roman Urdu when appropriate; keep code and technical documentation in English.
- Make reasonable implementation decisions and continue within the requested scope. Existing task authorization carries forward without repeated confirmation.
- Report what changed, the relevant checks and results, and any real limitations. Distinguish queued, partial, and completed work, and local verification from production verification.
- Update `README.md` when commands, setup, API usage, or deployment behavior change. Keep claims about deployed features aligned with the actual implementation.
