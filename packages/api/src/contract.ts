import { oc } from "@orpc/contract";
import { z } from "zod";
import {
  alertSchema,
  competitorSchema,
  intervalSchema,
  jobSchema,
  observationSchema,
  pageSchema,
  productSchema,
  settingsSchema,
  thresholdSchema,
  variantSchema,
} from "./models";

export const RPC_PATH = "/rpc";
const api = oc.errors({ NOT_FOUND: {}, CONFLICT: {}, BAD_REQUEST: {} });
const id = z.object({ id: z.string().min(1) });
const productOptions = z.object({
  active: z.boolean().optional(),
  intervalMinutes: intervalSchema.nullable().optional(),
  alertThreshold: thresholdSchema.nullable().optional(),
});

export const contract = {
  health: {
    check: api
      .route({
        method: "GET",
        path: "/health",
        summary: "Check database health",
      })
      .output(z.object({ status: z.literal("ok"), service: z.string() })),
  },
  competitors: {
    create: api
      .route({ method: "POST", path: "/competitors" })
      .input(
        z.object({ name: z.string().trim().min(1).max(200), website: z.url() }),
      )
      .output(competitorSchema),
    list: api
      .route({ method: "GET", path: "/competitors" })
      .input(pageSchema)
      .output(z.array(competitorSchema)),
    get: api
      .route({ method: "GET", path: "/competitors/{id}" })
      .input(id)
      .output(competitorSchema),
    update: api
      .route({ method: "PATCH", path: "/competitors/{id}" })
      .input(
        id.extend({
          name: z.string().trim().min(1).max(200).optional(),
          active: z.boolean().optional(),
        }),
      )
      .output(competitorSchema),
    refresh: api
      .route({ method: "POST", path: "/competitors/{id}/refresh" })
      .input(id.extend(pageSchema.shape))
      .output(z.object({ jobIds: z.array(z.string()), hasMore: z.boolean() })),
  },
  products: {
    create: api
      .route({ method: "POST", path: "/products" })
      .input(
        z
          .object({ competitorId: z.string(), url: z.url() })
          .extend(productOptions.shape),
      )
      .output(productSchema),
    list: api
      .route({ method: "GET", path: "/products" })
      .input(
        pageSchema.extend({
          competitorId: z.string().optional(),
          active: z.enum(["true", "false"]).optional(),
        }),
      )
      .output(z.array(productSchema)),
    get: api
      .route({ method: "GET", path: "/products/{id}" })
      .input(id)
      .output(
        z.object({ product: productSchema, variants: z.array(variantSchema) }),
      ),
    update: api
      .route({ method: "PATCH", path: "/products/{id}" })
      .input(id.extend(productOptions.shape))
      .output(productSchema),
    refresh: api
      .route({ method: "POST", path: "/products/{id}/refresh" })
      .input(id)
      .output(jobSchema),
  },
  variants: {
    get: api
      .route({ method: "GET", path: "/variants/{id}" })
      .input(id)
      .output(variantSchema),
    history: api
      .route({ method: "GET", path: "/variants/{id}/history" })
      .input(
        id
          .extend(pageSchema.shape)
          .extend({
            from: z.coerce.number().int().nonnegative().optional(),
            to: z.coerce.number().int().nonnegative().optional(),
          }),
      )
      .output(z.array(observationSchema)),
    daily: api
      .route({ method: "GET", path: "/variants/{id}/daily" })
      .input(
        id.extend({
          from: z.coerce.number().int().nonnegative(),
          to: z.coerce.number().int().nonnegative(),
        }),
      )
      .output(
        z.array(
          z.object({
            day: z.string(),
            currency: z.string().nullable(),
            min: z.string().nullable(),
            max: z.string().nullable(),
            last: z.string().nullable(),
            observations: z.number(),
            availability: z.string(),
          }),
        ),
      ),
  },
  jobs: {
    get: api
      .route({ method: "GET", path: "/jobs/{id}" })
      .input(id)
      .output(
        z.object({
          job: jobSchema,
          attempts: z.array(
            z.object({
              id: z.string(),
              number: z.number(),
              startedAt: z.number(),
              finishedAt: z.number().nullable(),
              stages: z.array(z.record(z.string(), z.unknown())),
              error: z.string().nullable(),
            }),
          ),
        }),
      ),
  },
  alerts: {
    list: api
      .route({ method: "GET", path: "/alerts" })
      .input(
        pageSchema.extend({
          productId: z.string().optional(),
          unread: z.enum(["true", "false"]).optional(),
        }),
      )
      .output(z.array(alertSchema)),
    read: api
      .route({ method: "POST", path: "/alerts/{id}/read" })
      .input(id)
      .output(alertSchema),
  },
  settings: {
    get: api.route({ method: "GET", path: "/settings" }).output(settingsSchema),
    update: api
      .route({ method: "PATCH", path: "/settings" })
      .input(settingsSchema.partial())
      .output(settingsSchema),
  },
};
