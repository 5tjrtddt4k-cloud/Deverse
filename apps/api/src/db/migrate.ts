import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { db, sqlite } from "./client";

// Applies every generated migration in ./drizzle to the configured database.
migrate(db, { migrationsFolder: "./drizzle" });
sqlite.close();
console.log("✓ migrations applied");
