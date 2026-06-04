import { setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import { env, isProd } from "../config/env";

// Cookie names — MUST match the frontend (Django constants.py).
export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";
export const LOGGED_IN_COOKIE = "logged_in";

// Lifetimes (Django constants.py).
const ACCESS_MAX_AGE = 60 * 60 * 24; // 24h
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7; // 7d

// Secure only over HTTPS (prod); SameSite=Lax in both like Django dev/prod.
const baseOptions = () => ({
  path: "/",
  sameSite: "Lax" as const,
  secure: isProd,
  domain: isProd ? env.COOKIE_DOMAIN : undefined,
});

/** Replicates set_auth_cookies: access_token + refresh_token (httpOnly) + logged_in. */
export function setAuthCookies(
  c: Context,
  opts: { accessToken?: string; refreshToken?: string },
): void {
  if (opts.refreshToken) {
    setCookie(c, REFRESH_TOKEN_COOKIE, opts.refreshToken, {
      ...baseOptions(),
      httpOnly: true,
      maxAge: REFRESH_MAX_AGE,
    });
  }

  if (opts.accessToken) {
    setCookie(c, ACCESS_TOKEN_COOKIE, opts.accessToken, {
      ...baseOptions(),
      httpOnly: true,
      maxAge: ACCESS_MAX_AGE,
    });
    // Non-httpOnly flag so the frontend can tell the user is logged in.
    setCookie(c, LOGGED_IN_COOKIE, "true", {
      ...baseOptions(),
      httpOnly: false,
      maxAge: ACCESS_MAX_AGE,
    });
  }
}

/** Replicates logout cookie deletion. */
export function clearAuthCookies(c: Context): void {
  const opts = { path: "/", domain: isProd ? env.COOKIE_DOMAIN : undefined };
  deleteCookie(c, ACCESS_TOKEN_COOKIE, opts);
  deleteCookie(c, REFRESH_TOKEN_COOKIE, opts);
  deleteCookie(c, LOGGED_IN_COOKIE, opts);
}
