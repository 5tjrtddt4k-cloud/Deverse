import { createMiddleware } from "hono/factory";
import { getCookie } from "hono/cookie";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { users } from "../db/schema";
import { verifyAccess } from "./jwt";
import { ACCESS_TOKEN_COOKIE } from "./cookies";

type UserRow = typeof users.$inferSelect;

// Context typing so handlers can read the authenticated user.
export type AuthVariables = { user: UserRow };

// Replicates JWTCookieAuthentication + IsAuthenticated:
// 1) Authorization: Bearer <token> header, else 2) access_token cookie.
// Loads the user, rejects inactive accounts, returns DRF-style 401 on failure.
export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(
  async (c, next) => {
    const header = c.req.header("Authorization");
    const bearer =
      header && header.startsWith("Bearer ") ? header.slice(7) : null;
    const token = bearer ?? getCookie(c, ACCESS_TOKEN_COOKIE) ?? null;

    if (!token) {
      return c.json(
        { detail: "Authentication credentials were not provided." },
        401,
      );
    }

    let userId: string;
    try {
      const claims = await verifyAccess(token);
      userId = claims.user_id;
    } catch {
      return c.json({ detail: "Given token not valid for any token type." }, 401);
    }

    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user || !user.is_active) {
      return c.json({ detail: "User not found or inactive." }, 401);
    }

    c.set("user", user);
    await next();
  },
);
