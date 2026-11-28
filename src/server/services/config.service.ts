import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { appConfigurations } from "@/server/db/schema";

export async function getPlatformConfig() {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(appConfigurations)
    .where(eq(appConfigurations.configKey, "default"))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(appConfigurations)
    .values({ configKey: "default" })
    .onConflictDoNothing({ target: appConfigurations.configKey })
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(appConfigurations)
    .where(eq(appConfigurations.configKey, "default"))
    .limit(1);

  return fallback;
}
