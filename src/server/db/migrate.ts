import { config } from "dotenv";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { getDb } from "./index";

config({ path: ".env.local" });
config();

async function main() {
  console.log("[DukaanX] Running Neon PostgreSQL migrations...");
  const db = getDb();
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[DukaanX] Migrations completed successfully.");
}

main().catch((err) => {
  console.error("[DukaanX] Migration failed:", err);
  process.exit(1);
});
