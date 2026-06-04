import { eq } from "drizzle-orm";
import { db, sqlite } from "./client";
import { users, projects } from "./schema";

// Smoke test: create a user + project, read the project back, then clean up.
// Proves the schema, FKs, defaults, and UUID generation all work end-to-end.
const email = `db-check-${Date.now()}@deverse.local`;

const [user] = await db
  .insert(users)
  .values({
    password: "!unusable",
    email,
    full_name: "DB Check User",
  })
  .returning();

if (!user) throw new Error("failed to insert user");

const [project] = await db
  .insert(projects)
  .values({
    user_id: user.id,
    project_type: "full_stack_app",
    name: "DB Check Project",
    description: "Created by db:check",
    frontend_port: 3100,
  })
  .returning();

if (!project) throw new Error("failed to insert project");

const found = await db.query.projects.findFirst({
  where: eq(projects.id, project.id),
});

if (!found) throw new Error("inserted project could not be read back");

console.log("✓ created + read project");
console.log({
  id: found.id,
  name: found.name,
  status: found.status, // default 'pending'
  project_type: found.project_type,
  theme_config: found.theme_config, // default {}
  frontend_port: found.frontend_port,
  user_id: found.user_id,
  created_at: found.created_at,
});

// Cascade deletes the project too — keeps the check idempotent.
await db.delete(users).where(eq(users.id, user.id));
sqlite.close();
console.log("✓ cleaned up");
