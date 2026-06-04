import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { authRoutes } from "./routes";
import { db, sqlite } from "../db/client";
import { users, emailVerificationTokens } from "../db/schema";
import type { AuthVariables } from "./middleware";

// End-to-end smoke test of the auth flow against the real handlers, driven
// through Hono's app.request (no network). Threads cookies like a browser.

const app = new Hono<{ Variables: AuthVariables }>();
app.route("/api/auth", authRoutes);

let passed = 0;
function assert(cond: boolean, label: string) {
  if (!cond) throw new Error(`FAILED: ${label}`);
  passed++;
  console.log(`✓ ${label}`);
}

// Minimal cookie jar: collect Set-Cookie name=value pairs, replay as Cookie.
const jar = new Map<string, string>();
function absorb(res: Response) {
  for (const sc of res.headers.getSetCookie()) {
    const [pair] = sc.split(";");
    const eq = pair!.indexOf("=");
    const name = pair!.slice(0, eq);
    const value = pair!.slice(eq + 1);
    if (value === "" || sc.includes("Max-Age=0")) jar.delete(name);
    else jar.set(name, value);
  }
}
function cookieHeader(): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}
function req(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (jar.size > 0) headers.set("Cookie", cookieHeader());
  if (init.body) headers.set("Content-Type", "application/json");
  return app.request(`/api/auth${path}`, { ...init, headers });
}

const email = `auth-check-${Date.now()}@deverse.local`;
const password = "Sup3rSecret";

try {
  // 1. health
  let res = await req("/health/");
  // deno-lint-ignore no-explicit-any -- test harness reads dynamic JSON
  let json: any = await res.json();
  assert(res.status === 200 && json.status === "healthy", "health → healthy");

  // 2. register → 201, inactive
  res = await req("/register/", {
    method: "POST",
    body: JSON.stringify({ email, password, full_name: "Auth Check" }),
  });
  json = await res.json();
  assert(res.status === 201 && json.email === email, "register → 201 {email}");

  // 3. weak password → 400 {password:[...]}
  res = await req("/register/", {
    method: "POST",
    body: JSON.stringify({
      email: `weak-${email}`,
      password: "weak",
      full_name: "x",
    }),
  });
  assert(res.status === 400, "register weak password → 400");

  // 4. login before verify → 400 invalid_credentials (inactive)
  res = await req("/login/", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  json = await res.json();
  assert(
    res.status === 400 && json.code === "invalid_credentials",
    "login before verify → 400 invalid_credentials",
  );

  // 5. verify email (pull token from DB)
  const tokenRow = await db.query.emailVerificationTokens.findFirst({
    where: eq(
      emailVerificationTokens.user_id,
      (await db.query.users.findFirst({ where: eq(users.email, email) }))!.id,
    ),
  });
  res = await req("/verify-email/", {
    method: "POST",
    body: JSON.stringify({ token: tokenRow!.token }),
  });
  json = await res.json();
  assert(
    res.status === 200 && /verified successfully/.test(json.message),
    "verify-email → 200",
  );

  // 6. login → 200 {user, access} + cookies
  res = await req("/login/", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  json = await res.json();
  absorb(res);
  assert(
    res.status === 200 && json.user.email === email && !!json.access,
    "login → 200 {user, access}",
  );
  assert(
    jar.has("access_token") &&
      jar.has("refresh_token") &&
      jar.get("logged_in") === "true",
    "login sets access_token + refresh_token + logged_in cookies",
  );
  // UserSerializer shape parity
  const ukeys = Object.keys(json.user).sort().join(",");
  assert(
    ukeys ===
      "avatar_url,created_at,email,full_name,id,preferences,updated_at",
    "user shape matches UserSerializer",
  );

  // 7. me with cookie → 200
  res = await req("/me/");
  json = await res.json();
  assert(res.status === 200 && json.user.email === email, "me (cookie) → 200");

  // 8. me with Bearer header → 200
  res = await app.request("/api/auth/me/", {
    headers: { Authorization: `Bearer ${json ? jar.get("access_token") : ""}` },
  });
  assert(res.status === 200, "me (Bearer header) → 200");

  // 9. me without auth → 401
  res = await app.request("/api/auth/me/");
  assert(res.status === 401, "me (no auth) → 401");

  // 10. refresh → 200 {access}
  res = await req("/refresh/", { method: "POST" });
  json = await res.json();
  absorb(res);
  assert(res.status === 200 && !!json.access, "refresh → 200 {access}");

  // 11. refresh without cookie → 400 missing_refresh_token
  res = await app.request("/api/auth/refresh/", { method: "POST" });
  json = await res.json();
  assert(
    res.status === 400 && json.code === "missing_refresh_token",
    "refresh (no cookie) → 400 missing_refresh_token",
  );

  // 12. sse-token → 200 {token, expires_in:300}
  res = await req("/sse-token/", { method: "POST" });
  json = await res.json();
  assert(
    res.status === 200 && !!json.token && json.expires_in === 300,
    "sse-token → 200 {token, expires_in:300}",
  );

  // 13. logout → 204 + clears cookies
  res = await req("/logout/", { method: "POST" });
  absorb(res);
  assert(res.status === 204, "logout → 204");
  assert(!jar.has("access_token"), "logout clears access_token cookie");

  console.log(`\n✓ all ${passed} auth checks passed`);
} finally {
  // cleanup
  await db.delete(users).where(eq(users.email, email));
  await db.delete(users).where(eq(users.email, `weak-${email}`));
  sqlite.close();
}
