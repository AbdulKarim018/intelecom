import type { D1Database } from "@cloudflare/workers-types";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function createDatabase(binding: D1Database) {
  return drizzle(binding, { schema });
}

export async function checkDatabase(binding: D1Database): Promise<void> {
  await createDatabase(binding).get(sql`SELECT 1`);
}
