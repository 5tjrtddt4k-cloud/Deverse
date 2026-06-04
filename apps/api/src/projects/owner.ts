import type { Context } from "hono";
import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { projects } from "../db/schema";
import type { AuthVariables } from "../auth/middleware";

export type ProjectRow = typeof projects.$inferSelect;

/**
 * Load a project owned by the authenticated user. Returns null if it doesn't
 * exist or isn't theirs — callers return 404 (mirrors get_object_or_404 +
 * the per-user queryset).
 */
export async function getOwnedProject(
  c: Context<{ Variables: AuthVariables }>,
  projectId: string,
): Promise<ProjectRow | null> {
  const user = c.get("user");
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.user_id, user.id)),
  });
  return project ?? null;
}

export function notFound(c: Context) {
  return c.json({ detail: "Not found." }, 404);
}
