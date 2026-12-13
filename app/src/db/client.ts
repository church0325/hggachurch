import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export async function getEnv() {
  return (await getCloudflareContext({ async: true })).env;
}

export async function getDb() {
  return drizzle((await getEnv()).DB, { schema });
}
