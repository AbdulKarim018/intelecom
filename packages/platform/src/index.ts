import { z } from "zod";

export { checkDatabase, createDatabase } from "./db";

export const serverEnvSchema = z.object({
  SERVICE_NAME: z.string().min(1),
});
