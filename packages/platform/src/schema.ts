import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const competitors = sqliteTable(
  "competitors",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    hostname: text().notNull(),
    active: integer({ mode: "boolean" }).notNull().default(true),
    createdAt: integer().notNull(),
  },
  (t) => [uniqueIndex("competitor_hostname").on(t.hostname)],
);

export const settings = sqliteTable("settings", {
  id: integer().primaryKey().default(1),
  intervalMinutes: integer().notNull().default(1440),
  alertThreshold: real().notNull().default(5),
  alertsEnabled: integer({ mode: "boolean" }).notNull().default(true),
});

export const products = sqliteTable(
  "products",
  {
    id: text().primaryKey(),
    competitorId: text()
      .notNull()
      .references(() => competitors.id),
    url: text().notNull(),
    active: integer({ mode: "boolean" }).notNull().default(true),
    intervalMinutes: integer(),
    alertThreshold: real(),
    nextCheckAt: integer().notNull(),
    lastSuccessAt: integer(),
    lastJobId: text(),
    variantCoverage: text({ enum: ["complete", "partial", "unknown"] })
      .notNull()
      .default("unknown"),
    warnings: text({ mode: "json" }).$type<string[]>().notNull().default([]),
    createdAt: integer().notNull(),
  },
  (t) => [
    uniqueIndex("product_url").on(t.url),
    index("product_due").on(t.active, t.nextCheckAt),
    index("product_competitor").on(t.competitorId, t.createdAt),
  ],
);

export const jobs = sqliteTable(
  "scrape_jobs",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => products.id),
    trigger: text({ enum: ["initial", "manual", "scheduled"] }).notNull(),
    status: text({
      enum: [
        "pending",
        "queued",
        "processing",
        "succeeded",
        "partial",
        "failed",
        "cancelled",
      ],
    }).notNull(),
    attempts: integer().notNull().default(0),
    leaseToken: text(),
    leaseUntil: integer().notNull().default(0),
    dispatchAfter: integer().notNull().default(0),
    error: text(),
    createdAt: integer().notNull(),
    completedAt: integer(),
  },
  (t) => [
    uniqueIndex("one_active_job_per_product")
      .on(t.productId)
      .where(sql`${t.status} IN ('pending', 'queued', 'processing')`),
    index("job_dispatch").on(t.status, t.dispatchAfter),
  ],
);

export const attempts = sqliteTable(
  "scrape_attempts",
  {
    id: text().primaryKey(),
    jobId: text()
      .notNull()
      .references(() => jobs.id),
    number: integer().notNull(),
    startedAt: integer().notNull(),
    finishedAt: integer(),
    stages: text({ mode: "json" })
      .$type<Record<string, unknown>[]>()
      .notNull()
      .default([]),
    error: text(),
  },
  (t) => [index("attempt_job").on(t.jobId)],
);

export const variants = sqliteTable(
  "variants",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => products.id),
    identityKey: text().notNull(),
    data: text({ mode: "json" }).$type<Record<string, unknown>>().notNull(),
    latestObservationId: text().notNull(),
    lastSeenAt: integer().notNull(),
  },
  (t) => [uniqueIndex("variant_identity").on(t.productId, t.identityKey)],
);

export const observations = sqliteTable(
  "observations",
  {
    id: text().primaryKey(),
    variantId: text()
      .notNull()
      .references(() => variants.id),
    jobId: text()
      .notNull()
      .references(() => jobs.id),
    observedAt: integer().notNull(),
    priceMinor: integer(),
    currency: text(),
    data: text({ mode: "json" }).$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    uniqueIndex("observation_job_variant").on(t.jobId, t.variantId),
    index("variant_history").on(t.variantId, t.observedAt),
  ],
);

export const alerts = sqliteTable(
  "alerts",
  {
    id: text().primaryKey(),
    productId: text()
      .notNull()
      .references(() => products.id),
    variantId: text()
      .notNull()
      .references(() => variants.id),
    previousObservationId: text()
      .notNull()
      .references(() => observations.id),
    observationId: text()
      .notNull()
      .references(() => observations.id),
    oldPrice: text().notNull(),
    newPrice: text().notNull(),
    currency: text().notNull(),
    changePercent: real().notNull(),
    threshold: real().notNull(),
    createdAt: integer().notNull(),
    readAt: integer(),
  },
  (t) => [
    uniqueIndex("alert_observation").on(t.observationId),
    index("alerts_created").on(t.createdAt),
  ],
);
