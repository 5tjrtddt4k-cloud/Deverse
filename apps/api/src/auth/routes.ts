import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { users } from "../db/schema";
import { env } from "../config/env";
import {
  hashPassword,
  verifyPassword,
} from "./password";
import {
  issueTokenPair,
  issueAccessFromUser,
  verifyRefresh,
  generateSseToken,
} from "./jwt";
import {
  setAuthCookies,
  clearAuthCookies,
  REFRESH_TOKEN_COOKIE,
} from "./cookies";
import { requireAuth, type AuthVariables } from "./middleware";
import { serializeUser } from "./serializers";
import { createVerificationToken, verifyEmailToken } from "./tokens";
import { sendVerificationEmail } from "./email";
import {
  getGoogleAuthUrl,
  getGithubAuthUrl,
  exchangeGoogleCode,
  exchangeGithubCode,
  getGoogleUserInfo,
  getGithubUserInfo,
  linkOrCreateUser,
} from "./oauth";

// All routes mirror apps/authentications (urls.py) under /api/auth/, including
// trailing slashes, so the existing frontend works unchanged.
export const authRoutes = new Hono<{ Variables: AuthVariables }>();

// Helper: DRF validation_error body shape — { code, message }.
const err = (code: string, message: string) => ({ code, message });

// Mirrors RegisterSerializer.validate_password complexity rules.
function passwordErrors(password: string): string[] {
  const errors: string[] = [];
  if (password.length < 8)
    errors.push("Password must be at least 8 characters long.");
  if (!/[A-Z]/.test(password))
    errors.push("Password must contain at least one uppercase letter.");
  if (!/[a-z]/.test(password))
    errors.push("Password must contain at least one lowercase letter.");
  if (!/\d/.test(password))
    errors.push("Password must contain at least one number.");
  return errors;
}

// --- POST /register/ --------------------------------------------------------
authRoutes.post("/register/", async (c) => {
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.full_name === "string" ? body.full_name : "";

  // DRF field-level required errors.
  const fieldErrors: Record<string, string[]> = {};
  if (!email) fieldErrors.email = ["This field is required."];
  if (!fullName) fieldErrors.full_name = ["This field is required."];
  if (!password) fieldErrors.password = ["This field is required."];
  if (Object.keys(fieldErrors).length > 0) return c.json(fieldErrors, 400);

  const pwErrors = passwordErrors(password);
  if (pwErrors.length > 0) return c.json({ password: pwErrors }, 400);

  // Duplicate email — matches the create() except branch shape.
  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (existing) {
    return c.json(
      err(
        "email_already_registered",
        "This email is already registered. Please use a different email.",
      ),
      400,
    );
  }

  // Create INACTIVE user (activated after email verification).
  const [user] = await db
    .insert(users)
    .values({
      email,
      full_name: fullName,
      password: hashPassword(password),
      is_active: false,
    })
    .returning();

  const token = await createVerificationToken(user!.id);
  await sendVerificationEmail(user!.email, user!.full_name, token);

  return c.json(
    {
      message:
        "Registration successful. Please check your email to verify your account.",
      email: user!.email,
    },
    201,
  );
});

// --- POST /login/ -----------------------------------------------------------
authRoutes.post("/login/", async (c) => {
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  const rememberMe = body.remember_me === true;

  if (!email) return c.json({ email: ["Email is required."] }, 400);
  if (!password) return c.json({ password: ["Password is required."] }, 400);

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  // Django's ModelBackend rejects bad password AND inactive users alike → None,
  // surfacing the same "invalid_credentials" error for both.
  const invalid = () =>
    c.json(
      err(
        "invalid_credentials",
        "Invalid credentials. Please check your email and password.",
      ),
      400,
    );
  if (!user) return invalid();
  if (!verifyPassword(password, user.password)) return invalid();
  if (!user.is_active) return invalid();

  const tokens = await issueTokenPair(user.id, rememberMe);
  setAuthCookies(c, {
    accessToken: tokens.access,
    refreshToken: tokens.refresh,
  });
  return c.json({ user: serializeUser(user), access: tokens.access });
});

// --- POST /refresh/ ---------------------------------------------------------
// NOTE: replicates Django exactly. The custom refresh action does NOT rotate the
// refresh token (it re-issues access from the existing refresh and re-sets the
// same refresh cookie). Also: the Django helper raises ValidationError, so error
// cases land as 400 {code,message} (not 401) — faithfully reproduced here.
authRoutes.post("/refresh/", async (c) => {
  const refreshToken = getCookie(c, REFRESH_TOKEN_COOKIE);
  if (!refreshToken) {
    return c.json(
      err("missing_refresh_token", "No refresh token provided"),
      400,
    );
  }

  try {
    const claims = await verifyRefresh(refreshToken);
    const access = await issueAccessFromUser(claims.user_id);
    // Re-set both cookies (same refresh token) to keep them in sync.
    setAuthCookies(c, { accessToken: access, refreshToken });
    return c.json({ access });
  } catch {
    return c.json(
      err("refresh_token_invalid", "Invalid or expired refresh token"),
      400,
    );
  }
});

// --- GET /me/ ---------------------------------------------------------------
authRoutes.get("/me/", requireAuth, (c) => {
  return c.json({ user: serializeUser(c.get("user")) });
});

// --- POST /logout/ ----------------------------------------------------------
// Clears cookies + 204. TODO: blacklist the refresh token once the SimpleJWT
// token_blacklist tables are added to the schema.
authRoutes.post("/logout/", (c) => {
  clearAuthCookies(c);
  return c.body(null, 204);
});

// --- POST /sse-token/ -------------------------------------------------------
authRoutes.post("/sse-token/", requireAuth, async (c) => {
  const token = await generateSseToken(c.get("user").id);
  return c.json({ token, expires_in: 300 });
});

// --- POST /verify-email/ ----------------------------------------------------
authRoutes.post("/verify-email/", async (c) => {
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const token = typeof body.token === "string" ? body.token : "";
  if (!token) {
    return c.json({ error: "Verification token is required" }, 400);
  }

  const result = await verifyEmailToken(token);
  if (!result.ok) {
    if (result.reason === "expired") {
      return c.json(
        { error: "Verification token has expired. Please request a new one." },
        400,
      );
    }
    return c.json({ error: "Invalid verification token" }, 400);
  }
  if (result.alreadyVerified) {
    return c.json({ message: "Email already verified" });
  }
  return c.json({ message: "Email verified successfully. You can now log in." });
});

// --- POST /resend-verification/ ---------------------------------------------
authRoutes.post("/resend-verification/", async (c) => {
  const start = Date.now();
  const body = await c.req.json().catch(() => ({}) as Record<string, unknown>);
  const email = typeof body.email === "string" ? body.email : "";

  if (!email) {
    return c.json({ error: "Email address is required" }, 400);
  }

  // Generic response — never reveals whether the email exists.
  const generic = {
    message:
      "If an unverified account exists with this email, a verification link has been sent.",
  };

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  if (user && !user.is_active) {
    const token = await createVerificationToken(user.id);
    await sendVerificationEmail(user.email, user.full_name, token);
  }

  // Constant-ish response time to thwart timing-based account enumeration.
  const elapsed = (Date.now() - start) / 1000;
  const minResponseTime = 0.5;
  if (elapsed < minResponseTime) {
    const jitter = Math.random() * 0.2;
    await new Promise((r) =>
      setTimeout(r, (minResponseTime - elapsed + jitter) * 1000),
    );
  }
  return c.json(generic);
});

// --- GET /health/ -----------------------------------------------------------
authRoutes.get("/health/", (c) => {
  let dbHealthy = true;
  try {
    db.$client.query("SELECT 1").get();
  } catch {
    dbHealthy = false;
  }
  return c.json(
    {
      status: dbHealthy ? "healthy" : "unhealthy",
      timestamp: Date.now() / 1000,
      database: dbHealthy ? "connected" : "disconnected",
      version: "1.0.0",
    },
    dbHealthy ? 200 : 503,
  );
});

// --- OAuth ------------------------------------------------------------------
function errorRedirect(c: import("hono").Context, code: string) {
  return c.redirect(`${env.FRONTEND_URL}/login?error=${code}`);
}

async function oauthSuccess(
  c: import("hono").Context,
  user: typeof users.$inferSelect,
) {
  const tokens = await issueTokenPair(user.id);
  setAuthCookies(c, {
    accessToken: tokens.access,
    refreshToken: tokens.refresh,
  });
  return c.redirect(`${env.FRONTEND_URL}/projects`);
}

authRoutes.get("/google/", (c) => c.redirect(getGoogleAuthUrl()));

authRoutes.get("/google/callback/", async (c) => {
  const code = c.req.query("code");
  if (!code) return errorRedirect(c, "missing_code");

  const accessToken = await exchangeGoogleCode(code);
  if (!accessToken) return errorRedirect(c, "token_exchange_failed");

  const info = await getGoogleUserInfo(accessToken);
  if (!info || !info.email) return errorRedirect(c, "user_info_failed");

  try {
    const user = await linkOrCreateUser({
      provider: "google",
      providerId: info.id,
      email: info.email,
      name: info.name,
      avatar: info.avatar,
    });
    return oauthSuccess(c, user);
  } catch {
    return errorRedirect(c, "account_link_failed");
  }
});

authRoutes.get("/github/login/", (c) => c.redirect(getGithubAuthUrl(false)));

authRoutes.get("/github/callback/", async (c) => {
  const code = c.req.query("code");
  if (!code) return errorRedirect(c, "missing_code");

  const accessToken = await exchangeGithubCode(code);
  if (!accessToken) return errorRedirect(c, "token_exchange_failed");

  const info = await getGithubUserInfo(accessToken);
  if (!info || !info.email) return errorRedirect(c, "user_info_failed");

  try {
    const user = await linkOrCreateUser({
      provider: "github",
      providerId: info.id,
      email: info.email,
      name: info.name,
      avatar: info.avatar,
    });
    return oauthSuccess(c, user);
  } catch {
    return errorRedirect(c, "account_link_failed");
  }
});
