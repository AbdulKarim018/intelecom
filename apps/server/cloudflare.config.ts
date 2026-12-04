import { bindings, defineConfig, triggers } from "cf/config";

// Stable local identity for cf migrations. Production D1 is provisioned separately.
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000001";
const PRODUCTION_DATABASE_ID = "214789ec-0038-4199-a93b-ae789df582c5";

export default defineConfig(({ mode }) => ({
  accountId: "f549df5909700501424190b5b86d5ff6",
  worker: {
    name: "intelecom-server",
    domains: ["intelecom-api.abdkrm.dev", "intelecom.abdkrm.dev"],
    compatibilityDate: "2026-11-27",
    entrypoint: "src/index.ts",
    assets: mode === "development" ? undefined : {
      runWorkerFirst: ["/api", "/api/*", "/rpc", "/rpc/*", "/health"],
    },
    triggers: [
      triggers.scheduled({
        schedule: "*/5 * * * *",
      }),
      triggers.queue({
        deadLetterQueue: "intelecom-scrapes-dead",
        maxBatchSize: 1,
        maxConcurrency: 1,
        maxRetries: 3,
        name: "intelecom-scrapes",
        retryDelay: 60,
      }),
      triggers.queue({
        maxBatchSize: 10,
        name: "intelecom-scrapes-dead",
      }),
    ],
    env: {
      SERVICE_NAME: bindings.text("intelecom"),
      AI_MODEL: bindings.text("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
      DB: bindings.d1({
        id: mode === "development" ? LOCAL_DATABASE_ID : PRODUCTION_DATABASE_ID,
      }),
      SCRAPE_QUEUE: bindings.queue({
        name: "intelecom-scrapes",
      }),
      AI: bindings.ai({}),
      BROWSER: bindings.browser({
        dev: {
          remote: true,
        },
      }),
    },
  },
}));
