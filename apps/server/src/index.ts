import { RPC_PATH } from "@intelecom/api";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { RPCHandler } from "@orpc/server/fetch";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { Hono } from "hono";

import { router } from "./router";
import { consume, scheduled, type ScrapeMessage } from "./tracking";

const API_PATH = "/api";
const rpc = new RPCHandler(router);
const openapi = new OpenAPIHandler(router, {
  plugins: [
    new OpenAPIReferencePlugin({
      docsPath: "/docs",
      specPath: "/openapi.json",
      schemaConverters: [new ZodToJsonSchemaConverter()],
      specGenerateOptions: {
        info: { title: "Intelecom API", version: "1.0.0" },
      },
    }),
  ],
});

const app = new Hono<{ Bindings: Env }>();

app.get("/health", (c) => c.json({ status: "ok" }));

app.use(`${RPC_PATH}/*`, async (c, next) => {
  const result = await rpc.handle(c.req.raw, {
    prefix: RPC_PATH,
    context: { env: c.env },
  });

  if (result.matched) {
    return c.newResponse(result.response.body, result.response);
  }

  await next();
});

app.use(`${API_PATH}/*`, async (c, next) => {
  const result = await openapi.handle(c.req.raw, {
    prefix: API_PATH,
    context: { env: c.env },
  });

  if (result.matched) {
    return c.newResponse(result.response.body, result.response);
  }

  await next();
});

export { app };

export default {
  fetch: app.fetch,
  queue: consume,
  scheduled: async (_controller: ScheduledController, env: Env) =>
    scheduled(env),
} satisfies ExportedHandler<Env, ScrapeMessage>;
