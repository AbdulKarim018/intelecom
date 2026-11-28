import { z } from "zod";

export const intervalSchema = z.number().int().min(60).max(43200);
export const thresholdSchema = z.number().positive().max(1000);
export const coverageSchema = z.enum(["complete", "partial", "unknown"]);
export const snapshotSchema = z.object({
  identityKey: z.string().min(1),
  sourceId: z.string().nullable(),
  name: z.string().min(1),
  description: z.string().nullable(),
  brand: z.string().nullable(),
  sku: z.string().nullable(),
  gtin: z.string().nullable(),
  attributes: z.record(z.string(), z.string()),
  images: z.array(z.url()),
  url: z.url(),
  price: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .nullable(),
  regularPrice: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .nullable(),
  salePrice: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .nullable(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable(),
  availability: z.enum([
    "in_stock",
    "out_of_stock",
    "preorder",
    "backorder",
    "discontinued",
    "unknown",
  ]),
  stockQuantity: z.number().int().nonnegative().nullable(),
  source: z.enum(["fetch_jsonld", "browser_jsonld", "browser_ai"]),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

export const competitorSchema = z.object({
  id: z.string(),
  name: z.string(),
  hostname: z.string(),
  active: z.boolean(),
  createdAt: z.number(),
});
export const productSchema = z.object({
  id: z.string(),
  competitorId: z.string(),
  url: z.url(),
  active: z.boolean(),
  intervalMinutes: intervalSchema.nullable(),
  alertThreshold: thresholdSchema.nullable(),
  nextCheckAt: z.number(),
  lastSuccessAt: z.number().nullable(),
  lastJobId: z.string().nullable(),
  variantCoverage: coverageSchema,
  warnings: z.array(z.string()),
  createdAt: z.number(),
});
export const variantSchema = z.object({
  id: z.string(),
  productId: z.string(),
  identityKey: z.string(),
  data: snapshotSchema,
  latestObservationId: z.string(),
  lastSeenAt: z.number(),
});
export const observationSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  jobId: z.string(),
  observedAt: z.number(),
  data: snapshotSchema,
});
export const jobSchema = z.object({
  id: z.string(),
  productId: z.string(),
  trigger: z.enum(["initial", "manual", "scheduled"]),
  status: z.enum([
    "pending",
    "queued",
    "processing",
    "succeeded",
    "partial",
    "failed",
    "cancelled",
  ]),
  attempts: z.number(),
  error: z.string().nullable(),
  createdAt: z.number(),
  completedAt: z.number().nullable(),
});
export const settingsSchema = z.object({
  intervalMinutes: intervalSchema,
  alertThreshold: thresholdSchema,
  alertsEnabled: z.boolean(),
});
export const alertSchema = z.object({
  id: z.string(),
  productId: z.string(),
  variantId: z.string(),
  previousObservationId: z.string(),
  observationId: z.string(),
  oldPrice: z.string(),
  newPrice: z.string(),
  currency: z.string(),
  changePercent: z.number(),
  threshold: z.number(),
  createdAt: z.number(),
  readAt: z.number().nullable(),
});
export const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
