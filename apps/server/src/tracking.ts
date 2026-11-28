import { and, asc, eq, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { createDatabase } from "@intelecom/platform";
import {
  alerts,
  attempts,
  competitors,
  jobs,
  observations,
  products,
  settings,
  variants,
} from "@intelecom/platform/schema";
import { snapshotSchema } from "@intelecom/api/models";
import {
  cloudflareProviders,
  scrapeProduct,
  ScrapeError,
  type ScrapeProviders,
  type ScrapeResult,
} from "./scraping/pipeline";
import { minorUnits, priceChange } from "./scraping/money";

export type Database = ReturnType<typeof createDatabase>;
export type ScrapeMessage = { version: 1; jobId: string };
export const ACTIVE_JOBS = ["pending", "queued", "processing"] as const;
const LEASE_MS = 5 * 60_000;
const defaults = {
  id: 1,
  intervalMinutes: 1440,
  alertThreshold: 5,
  alertsEnabled: true,
};

export async function getSettings(db: Database) {
  return (
    (await db.select().from(settings).where(eq(settings.id, 1)).get()) ??
    defaults
  );
}

export async function getActiveJob(db: Database, productId: string) {
  return db
    .select()
    .from(jobs)
    .where(
      and(
        eq(jobs.productId, productId),
        inArray(jobs.status, [...ACTIVE_JOBS]),
      ),
    )
    .get();
}

export async function createJob(
  db: Database,
  productId: string,
  trigger: "initial" | "manual" | "scheduled",
) {
  const now = Date.now();
  const existing = await getActiveJob(db, productId);
  if (existing) return existing;
  const [created] = await db
    .insert(jobs)
    .values({
      id: crypto.randomUUID(),
      productId,
      trigger,
      status: "pending",
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning();
  const job = created ?? (await getActiveJob(db, productId));
  if (!job) throw new Error("Could not create a scrape job");
  await db
    .update(products)
    .set({ lastJobId: job.id })
    .where(eq(products.id, productId));
  return job;
}

export async function dispatchPending(env: Env, onlyJobId?: string) {
  const db = createDatabase(env.DB);
  const now = Date.now();
  const pending = await db
    .select()
    .from(jobs)
    .where(
      and(
        eq(jobs.status, "pending"),
        lte(jobs.dispatchAfter, now),
        onlyJobId ? eq(jobs.id, onlyJobId) : undefined,
      ),
    )
    .orderBy(asc(jobs.createdAt))
    .limit(100);
  for (const job of pending) {
    const claimed = await db
      .update(jobs)
      .set({ dispatchAfter: now + 60_000 })
      .where(
        and(
          eq(jobs.id, job.id),
          eq(jobs.status, "pending"),
          lte(jobs.dispatchAfter, now),
        ),
      )
      .returning({ id: jobs.id });
    if (!claimed.length) continue;
    try {
      await env.SCRAPE_QUEUE.send({
        version: 1,
        jobId: job.id,
      } satisfies ScrapeMessage);
      await db
        .update(jobs)
        .set({ status: "queued", dispatchAfter: now + 20 * 60_000 })
        .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending")));
    } catch (error) {
      await db
        .update(jobs)
        .set({ error: `Queue dispatch failed: ${String(error).slice(0, 300)}` })
        .where(and(eq(jobs.id, job.id), eq(jobs.status, "pending")));
    }
  }
}

export async function scheduled(env: Env) {
  const db = createDatabase(env.DB);
  const now = Date.now();
  // Recover messages lost to retention, failed publishing, or a crashed consumer.
  await db
    .update(jobs)
    .set({
      status: "pending",
      leaseToken: null,
      leaseUntil: 0,
      dispatchAfter: now,
    })
    .where(and(eq(jobs.status, "processing"), lt(jobs.leaseUntil, now)));
  await db
    .update(jobs)
    .set({ status: "pending", dispatchAfter: now })
    .where(and(eq(jobs.status, "queued"), lt(jobs.dispatchAfter, now)));
  const config = await getSettings(db);
  const due = await db
    .select({ product: products })
    .from(products)
    .innerJoin(competitors, eq(competitors.id, products.competitorId))
    .where(
      and(
        eq(products.active, true),
        eq(competitors.active, true),
        lte(products.nextCheckAt, now),
      ),
    )
    .orderBy(asc(products.nextCheckAt))
    .limit(100);
  for (const { product } of due) {
    const job = await createJob(db, product.id, "scheduled");
    // An initial/manual job can satisfy this due check without creating another job.
    await db
      .update(products)
      .set({
        nextCheckAt:
          now + (product.intervalMinutes ?? config.intervalMinutes) * 60_000,
        lastJobId: job.id,
      })
      .where(and(eq(products.id, product.id), lte(products.nextCheckAt, now)));
  }
  await dispatchPending(env);
}

async function saveResult(
  db: Database,
  job: typeof jobs.$inferSelect,
  token: string,
  result: ScrapeResult,
  attemptId: string,
) {
  const now = Date.now();
  const product = await db
    .select()
    .from(products)
    .where(eq(products.id, job.productId))
    .get();
  if (!product) throw new Error("Product disappeared");
  const config = await getSettings(db);
  const threshold = product.alertThreshold ?? config.alertThreshold;
  const guard = sql`EXISTS (SELECT 1 FROM scrape_jobs WHERE id = ${job.id} AND status = 'processing' AND leaseToken = ${token} AND leaseUntil > ${now})`;
  const statements: BatchItem<"sqlite">[] = [];
  for (const data of result.variants) {
    const oldVariant = await db
      .select()
      .from(variants)
      .where(
        and(
          eq(variants.productId, product.id),
          eq(variants.identityKey, data.identityKey),
        ),
      )
      .get();
    const variantId = oldVariant?.id ?? crypto.randomUUID();
    const observationId = `${job.id}:${variantId}`;
    const previous = await db
      .select()
      .from(observations)
      .where(
        and(
          eq(observations.variantId, variantId),
          isNotNull(observations.priceMinor),
        ),
      )
      .orderBy(
        sql`${observations.observedAt} DESC`,
        sql`${observations.id} DESC`,
      )
      .get();
    const price = minorUnits(data.price, data.currency);
    statements.push(
      db
        .insert(variants)
        .select(
          sql`SELECT ${variantId}, ${product.id}, ${data.identityKey}, ${JSON.stringify(data)}, ${observationId}, ${now} WHERE ${guard}`,
        )
        .onConflictDoUpdate({
          target: [variants.productId, variants.identityKey],
          set: { data, latestObservationId: observationId, lastSeenAt: now },
        }),
    );
    statements.push(
      db
        .insert(observations)
        .select(
          sql`SELECT ${observationId}, ${variantId}, ${job.id}, ${now}, ${price}, ${data.currency}, ${JSON.stringify(data)} WHERE ${guard}`,
        )
        .onConflictDoNothing({
          target: [observations.jobId, observations.variantId],
        }),
    );
    const change =
      previous?.currency === data.currency
        ? priceChange(previous?.priceMinor ?? null, price, threshold)
        : null;
    if (
      config.alertsEnabled &&
      change !== null &&
      previous &&
      data.price &&
      data.currency
    ) {
      const previousData = snapshotSchema.parse(previous.data);
      statements.push(
        db
          .insert(alerts)
          .select(
            sql`SELECT ${crypto.randomUUID()}, ${product.id}, ${variantId}, ${previous.id}, ${observationId}, ${previousData.price!}, ${data.price}, ${data.currency}, ${change}, ${threshold}, ${now}, NULL WHERE ${guard}`,
          )
          .onConflictDoNothing({ target: alerts.observationId }),
      );
    }
  }
  statements.push(
    db
      .update(products)
      .set({
        lastSuccessAt: now,
        variantCoverage: result.coverage,
        warnings: result.warnings,
      })
      .where(and(eq(products.id, product.id), guard)),
  );
  statements.push(
    db
      .update(attempts)
      .set({ finishedAt: now, stages: result.stages })
      .where(and(eq(attempts.id, attemptId), guard)),
  );
  const partial =
    result.coverage === "partial" ||
    result.variants.some(
      (value) => value.price === null || value.currency === null,
    );
  statements.push(
    db
      .update(jobs)
      .set({
        status: partial ? "partial" : "succeeded",
        completedAt: now,
        error: null,
        leaseUntil: 0,
        leaseToken: null,
      })
      .where(and(eq(jobs.id, job.id), guard)),
  );
  await db.batch(statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
}

export async function processJob(
  env: Env,
  jobId: string,
  providers: ScrapeProviders = cloudflareProviders(env),
): Promise<{ retryAfter?: number }> {
  const db = createDatabase(env.DB);
  const token = crypto.randomUUID();
  const now = Date.now();
  const job = await db.select().from(jobs).where(eq(jobs.id, jobId)).get();
  if (!job || !ACTIVE_JOBS.includes(job.status as (typeof ACTIVE_JOBS)[number]))
    return {};
  if (job.status === "processing" && job.leaseUntil > now)
    return { retryAfter: Math.ceil((job.leaseUntil - now) / 1000) + 1 };
  const product = await db
    .select()
    .from(products)
    .innerJoin(competitors, eq(competitors.id, products.competitorId))
    .where(eq(products.id, job.productId))
    .get();
  if (!product || !product.products.active || !product.competitors.active) {
    await db
      .update(jobs)
      .set({ status: "cancelled", completedAt: now })
      .where(
        and(eq(jobs.id, jobId), inArray(jobs.status, ["pending", "queued"])),
      );
    return {};
  }
  const claimed = await db
    .update(jobs)
    .set({
      status: "processing",
      attempts: sql`${jobs.attempts} + 1`,
      leaseToken: token,
      leaseUntil: now + LEASE_MS,
    })
    .where(
      and(
        eq(jobs.id, jobId),
        inArray(jobs.status, [...ACTIVE_JOBS]),
        lte(jobs.leaseUntil, now),
      ),
    )
    .returning();
  const current = claimed[0];
  if (!current) return { retryAfter: 60 };
  if (current.attempts > 4) {
    await db
      .update(jobs)
      .set({
        status: "failed",
        completedAt: now,
        error: "Scrape retry limit reached",
        leaseUntil: 0,
      })
      .where(and(eq(jobs.id, jobId), eq(jobs.leaseToken, token)));
    return {};
  }
  const attemptId = crypto.randomUUID();
  await db
    .insert(attempts)
    .values({ id: attemptId, jobId, number: current.attempts, startedAt: now });
  try {
    const result = await scrapeProduct(product.products.url, providers);
    await saveResult(db, current, token, result, attemptId);
    return {};
  } catch (error) {
    const failure = String(error).slice(0, 1000);
    const retryable = !(error instanceof ScrapeError) || error.retryable;
    const retryAfter = Math.min(3600, 60 * 2 ** (current.attempts - 1));
    const retry = retryable && current.attempts < 4;
    const guard = and(
      eq(jobs.id, jobId),
      eq(jobs.leaseToken, token),
      eq(jobs.status, "processing"),
    );
    await db.batch([
      db
        .update(attempts)
        .set({
          finishedAt: Date.now(),
          error: failure,
          stages: error instanceof ScrapeError ? error.stages : [],
        })
        .where(eq(attempts.id, attemptId)),
      db
        .update(jobs)
        .set({
          status: retry ? "queued" : "failed",
          error: failure,
          leaseToken: null,
          leaseUntil: 0,
          dispatchAfter: Date.now() + (retryAfter + 1200) * 1000,
          completedAt: retry ? null : Date.now(),
        })
        .where(guard),
    ]);
    return retry ? { retryAfter } : {};
  }
}

export async function consume(batch: MessageBatch<ScrapeMessage>, env: Env) {
  const db = createDatabase(env.DB);
  for (const message of batch.messages) {
    const body = message.body;
    if (body?.version !== 1 || typeof body.jobId !== "string") {
      message.ack();
      continue;
    }
    try {
      if (batch.queue === "intelecom-scrapes-dead") {
        await db
          .update(jobs)
          .set({
            status: "failed",
            error: "Queue delivery retries exhausted",
            completedAt: Date.now(),
            leaseUntil: 0,
            leaseToken: null,
          })
          .where(
            and(
              eq(jobs.id, body.jobId),
              inArray(jobs.status, ["pending", "queued"]),
            ),
          );
        message.ack();
        continue;
      }
      const result = await processJob(env, body.jobId);
      if (result.retryAfter !== undefined)
        message.retry({ delaySeconds: result.retryAfter });
      else message.ack();
    } catch (error) {
      console.error("Scrape consumer failed", {
        jobId: body.jobId,
        error: String(error),
      });
      message.retry({ delaySeconds: 60 });
    }
  }
}
