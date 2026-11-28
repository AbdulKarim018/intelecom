import { contract } from "@intelecom/api";
import { snapshotSchema, variantSchema } from "@intelecom/api/models";
import {
  checkDatabase,
  createDatabase,
  serverEnvSchema,
} from "@intelecom/platform";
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
import { implement, ORPCError } from "@orpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import {
  createJob,
  dispatchPending,
  getSettings,
  type Database,
} from "./tracking";
import { formatMinor } from "./scraping/money";
import { hostname, publicUrl } from "./scraping/url";

const api = implement(contract).$context<{ env: Env }>();
function required<T>(value: T | undefined): T {
  if (!value) throw new ORPCError("NOT_FOUND");
  return value;
}
function validatedUrl(value: string): string {
  try {
    return publicUrl(value).href;
  } catch (error) {
    throw new ORPCError("BAD_REQUEST", { message: String(error) });
  }
}
async function productById(db: Database, id: string) {
  return required(
    await db.select().from(products).where(eq(products.id, id)).get(),
  );
}
async function activeProduct(db: Database, id: string) {
  const product = await productById(db, id);
  const competitor = required(
    await db
      .select()
      .from(competitors)
      .where(eq(competitors.id, product.competitorId))
      .get(),
  );
  if (!product.active || !competitor.active)
    throw new ORPCError("CONFLICT", {
      message: "Product or competitor is paused",
    });
  return product;
}

export const router = api.router({
  health: {
    check: api.health.check.handler(async ({ context }) => {
      const { SERVICE_NAME } = serverEnvSchema.parse(context.env);
      await checkDatabase(context.env.DB);
      return { status: "ok", service: SERVICE_NAME };
    }),
  },
  competitors: {
    create: api.competitors.create.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const host = hostname(validatedUrl(input.website));
      const [value] = await db
        .insert(competitors)
        .values({
          id: crypto.randomUUID(),
          name: input.name,
          hostname: host,
          createdAt: Date.now(),
        })
        .onConflictDoNothing()
        .returning();
      if (!value)
        throw new ORPCError("CONFLICT", {
          message: "Competitor hostname already exists",
        });
      return value;
    }),
    list: api.competitors.list.handler(({ input, context }) =>
      createDatabase(context.env.DB)
        .select()
        .from(competitors)
        .orderBy(asc(competitors.createdAt), asc(competitors.id))
        .limit(input.limit)
        .offset(input.offset),
    ),
    get: api.competitors.get.handler(async ({ input, context }) =>
      required(
        await createDatabase(context.env.DB)
          .select()
          .from(competitors)
          .where(eq(competitors.id, input.id))
          .get(),
      ),
    ),
    update: api.competitors.update.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const { id, ...patch } = input;
      if (Object.keys(patch).length)
        await db.update(competitors).set(patch).where(eq(competitors.id, id));
      return required(
        await db.select().from(competitors).where(eq(competitors.id, id)).get(),
      );
    }),
    refresh: api.competitors.refresh.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const competitor = required(
        await db
          .select()
          .from(competitors)
          .where(eq(competitors.id, input.id))
          .get(),
      );
      if (!competitor.active)
        throw new ORPCError("CONFLICT", { message: "Competitor is paused" });
      const found = await db
        .select()
        .from(products)
        .where(
          and(eq(products.competitorId, input.id), eq(products.active, true)),
        )
        .orderBy(asc(products.createdAt), asc(products.id))
        .limit(input.limit + 1)
        .offset(input.offset);
      const jobIds: string[] = [];
      for (const product of found.slice(0, input.limit))
        jobIds.push((await createJob(db, product.id, "manual")).id);
      await dispatchPending(context.env);
      return { jobIds, hasMore: found.length > input.limit };
    }),
  },
  products: {
    create: api.products.create.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const competitor = required(
        await db
          .select()
          .from(competitors)
          .where(eq(competitors.id, input.competitorId))
          .get(),
      );
      const url = validatedUrl(input.url);
      if (hostname(url) !== competitor.hostname)
        throw new ORPCError("BAD_REQUEST", {
          message: "Product URL must belong to its competitor hostname",
        });
      const duplicate = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.url, url))
        .get();
      if (duplicate)
        throw new ORPCError("CONFLICT", {
          message: "Product URL is already tracked",
        });
      const config = await getSettings(db);
      const now = Date.now();
      const id = crypto.randomUUID();
      const jobId = crypto.randomUUID();
      const active = input.active ?? true;
      const queue = active && competitor.active;
      const initial = {
        id,
        competitorId: competitor.id,
        url,
        active,
        intervalMinutes: input.intervalMinutes ?? null,
        alertThreshold: input.alertThreshold ?? null,
        nextCheckAt: Math.round(
          now +
            (input.intervalMinutes ?? config.intervalMinutes) *
              60_000 *
              (0.5 + Math.random() * 0.5),
        ),
        createdAt: now,
        lastJobId: queue ? jobId : null,
      };
      try {
        if (queue)
          await db.batch([
            db.insert(products).values(initial),
            db
              .insert(jobs)
              .values({
                id: jobId,
                productId: id,
                trigger: "initial",
                status: "pending",
                createdAt: now,
              }),
          ]);
        else await db.insert(products).values(initial);
      } catch (error) {
        if (String(error).includes("UNIQUE"))
          throw new ORPCError("CONFLICT", {
            message: "Product URL is already tracked",
          });
        throw error;
      }
      if (queue) await dispatchPending(context.env, jobId);
      return productById(db, id);
    }),
    list: api.products.list.handler(({ input, context }) =>
      createDatabase(context.env.DB)
        .select()
        .from(products)
        .where(
          and(
            input.competitorId
              ? eq(products.competitorId, input.competitorId)
              : undefined,
            input.active
              ? eq(products.active, input.active === "true")
              : undefined,
          ),
        )
        .orderBy(desc(products.createdAt), asc(products.id))
        .limit(input.limit)
        .offset(input.offset),
    ),
    get: api.products.get.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const product = await productById(db, input.id);
      return {
        product,
        variants: (
          await db
            .select()
            .from(variants)
            .where(eq(variants.productId, input.id))
            .orderBy(asc(variants.id))
        ).map((value) => variantSchema.parse(value)),
      };
    }),
    update: api.products.update.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const product = await productById(db, input.id);
      const { id, ...patch } = input;
      const config = await getSettings(db);
      const interval =
        input.intervalMinutes === undefined
          ? product.intervalMinutes
          : input.intervalMinutes;
      const nextCheckAt =
        input.intervalMinutes !== undefined || input.active === true
          ? Date.now() + (interval ?? config.intervalMinutes) * 60_000
          : product.nextCheckAt;
      await db
        .update(products)
        .set({ ...patch, nextCheckAt })
        .where(eq(products.id, id));
      return productById(db, id);
    }),
    refresh: api.products.refresh.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      await activeProduct(db, input.id);
      const job = await createJob(db, input.id, "manual");
      await dispatchPending(context.env, job.id);
      return required(
        await db.select().from(jobs).where(eq(jobs.id, job.id)).get(),
      );
    }),
  },
  variants: {
    get: api.variants.get.handler(async ({ input, context }) =>
      variantSchema.parse(
        required(
          await createDatabase(context.env.DB)
            .select()
            .from(variants)
            .where(eq(variants.id, input.id))
            .get(),
        ),
      ),
    ),
    history: api.variants.history.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      required(
        await db
          .select({ id: variants.id })
          .from(variants)
          .where(eq(variants.id, input.id))
          .get(),
      );
      if (
        input.from !== undefined &&
        input.to !== undefined &&
        input.from > input.to
      )
        throw new ORPCError("BAD_REQUEST", { message: "from must precede to" });
      const history = await db
        .select()
        .from(observations)
        .where(
          and(
            eq(observations.variantId, input.id),
            input.from !== undefined
              ? gte(observations.observedAt, input.from)
              : undefined,
            input.to !== undefined
              ? lte(observations.observedAt, input.to)
              : undefined,
          ),
        )
        .orderBy(desc(observations.observedAt), desc(observations.id))
        .limit(input.limit)
        .offset(input.offset);
      return history.map((value) => ({
        ...value,
        data: snapshotSchema.parse(value.data),
      }));
    }),
    daily: api.variants.daily.handler(async ({ input, context }) => {
      if (input.to < input.from || input.to - input.from > 366 * 86400000)
        throw new ORPCError("BAD_REQUEST", {
          message: "Use a date range of at most 366 days",
        });
      const db = createDatabase(context.env.DB);
      required(
        await db
          .select({ id: variants.id })
          .from(variants)
          .where(eq(variants.id, input.id))
          .get(),
      );
      const rows = await db.all<{
        day: string;
        currency: string | null;
        minPrice: number | null;
        maxPrice: number | null;
        lastPrice: number | null;
        observations: number;
        availability: string;
      }>(sql`
        WITH ranked AS (
          SELECT *, strftime('%Y-%m-%d', observedAt / 1000, 'unixepoch') AS day,
          row_number() OVER (PARTITION BY strftime('%Y-%m-%d', observedAt / 1000, 'unixepoch'), currency ORDER BY observedAt DESC, id DESC) AS rank
          FROM observations WHERE variantId = ${input.id} AND observedAt >= ${input.from} AND observedAt <= ${input.to}
        ) SELECT day, currency, min(priceMinor) AS minPrice, max(priceMinor) AS maxPrice,
          max(CASE WHEN rank = 1 THEN priceMinor END) AS lastPrice,
          count(*) AS observations, max(CASE WHEN rank = 1 THEN json_extract(data, '$.availability') END) AS availability
          FROM ranked GROUP BY day, currency ORDER BY day ASC`);
      return rows.map((row) => ({
        day: row.day,
        currency: row.currency,
        min:
          row.currency && row.minPrice !== null
            ? formatMinor(row.minPrice, row.currency)
            : null,
        max:
          row.currency && row.maxPrice !== null
            ? formatMinor(row.maxPrice, row.currency)
            : null,
        last:
          row.currency && row.lastPrice !== null
            ? formatMinor(row.lastPrice, row.currency)
            : null,
        observations: row.observations,
        availability: row.availability,
      }));
    }),
  },
  jobs: {
    get: api.jobs.get.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      return {
        job: required(
          await db.select().from(jobs).where(eq(jobs.id, input.id)).get(),
        ),
        attempts: await db
          .select()
          .from(attempts)
          .where(eq(attempts.jobId, input.id))
          .orderBy(asc(attempts.startedAt)),
      };
    }),
  },
  alerts: {
    list: api.alerts.list.handler(({ input, context }) =>
      createDatabase(context.env.DB)
        .select()
        .from(alerts)
        .where(
          and(
            input.productId ? eq(alerts.productId, input.productId) : undefined,
            input.unread === "true"
              ? isNull(alerts.readAt)
              : input.unread === "false"
                ? isNotNull(alerts.readAt)
                : undefined,
          ),
        )
        .orderBy(desc(alerts.createdAt), desc(alerts.id))
        .limit(input.limit)
        .offset(input.offset),
    ),
    read: api.alerts.read.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const [value] = await db
        .update(alerts)
        .set({ readAt: sql`coalesce(${alerts.readAt}, ${Date.now()})` })
        .where(eq(alerts.id, input.id))
        .returning();
      return required(value);
    }),
  },
  settings: {
    get: api.settings.get.handler(({ context }) =>
      getSettings(createDatabase(context.env.DB)),
    ),
    update: api.settings.update.handler(async ({ input, context }) => {
      const db = createDatabase(context.env.DB);
      const current = await getSettings(db);
      const next = { ...current, ...input, id: 1 };
      const update = db
        .insert(settings)
        .values(next)
        .onConflictDoUpdate({ target: settings.id, set: input });
      if (!Object.keys(input).length) return current;
      if (input.intervalMinutes !== undefined) {
        await db.batch([
          update,
          db
            .update(products)
            .set({ nextCheckAt: Date.now() + input.intervalMinutes * 60_000 })
            .where(isNull(products.intervalMinutes)),
        ]);
      } else await update;
      return getSettings(db);
    }),
  },
});
