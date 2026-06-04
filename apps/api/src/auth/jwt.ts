import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env";

// JWTs that match djangorestframework-simplejwt's claim shape exactly, so the
// frontend (and any existing token) keeps working unchanged.
//   access:  { token_type:"access",  exp, iat, jti, user_id }
//   refresh: { token_type:"refresh", exp, iat, jti, user_id }
//   sse:     { type:"sse_token", user_id, iat, exp }
// HS256 signed with SECRET_KEY (== Django SIMPLE_JWT.SIGNING_KEY).

const KEY = new TextEncoder().encode(env.SECRET_KEY);
const ALG = "HS256";

const SSE_TOKEN_MAX_AGE_SECONDS = 300;

export interface AccessRefreshClaims {
  token_type: "access" | "refresh";
  user_id: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface SseClaims {
  type: "sse_token";
  user_id: string;
  iat: number;
  exp: number;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

async function sign(
  payload: Record<string, unknown>,
  iat: number,
  exp: number,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: ALG, typ: "JWT" })
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(KEY);
}

/**
 * Issue an access+refresh pair for a user (mirrors get_tokens_for_user).
 * Refresh lifetime is 1 day, or 7 days when remember_me is set.
 */
export async function issueTokenPair(
  userId: string,
  rememberMe = false,
): Promise<{ access: string; refresh: string }> {
  const iat = nowSeconds();
  const accessExp = iat + env.ACCESS_TOKEN_LIFETIME_HOURS * 3600;
  const refreshExp = iat + (rememberMe ? 7 : 1) * 86400;

  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();

  const [access, refresh] = await Promise.all([
    sign(
      { token_type: "access", user_id: userId, jti: accessJti },
      iat,
      accessExp,
    ),
    sign(
      { token_type: "refresh", user_id: userId, jti: refreshJti },
      iat,
      refreshExp,
    ),
  ]);

  return { access, refresh };
}

/** Issue a fresh access token from a valid refresh token's user (no rotation). */
export async function issueAccessFromUser(userId: string): Promise<string> {
  const iat = nowSeconds();
  const exp = iat + env.ACCESS_TOKEN_LIFETIME_HOURS * 3600;
  return sign(
    { token_type: "access", user_id: userId, jti: crypto.randomUUID() },
    iat,
    exp,
  );
}

export async function verifyAccess(token: string): Promise<AccessRefreshClaims> {
  const { payload } = await jwtVerify(token, KEY, { algorithms: [ALG] });
  if (payload.token_type !== "access") throw new Error("not an access token");
  return payload as unknown as AccessRefreshClaims;
}

export async function verifyRefresh(
  token: string,
): Promise<AccessRefreshClaims> {
  const { payload } = await jwtVerify(token, KEY, { algorithms: [ALG] });
  if (payload.token_type !== "refresh") throw new Error("not a refresh token");
  return payload as unknown as AccessRefreshClaims;
}

export async function generateSseToken(userId: string): Promise<string> {
  const iat = nowSeconds();
  const exp = iat + SSE_TOKEN_MAX_AGE_SECONDS;
  return sign({ type: "sse_token", user_id: userId }, iat, exp);
}

export async function verifySseToken(token: string): Promise<SseClaims> {
  const { payload } = await jwtVerify(token, KEY, { algorithms: [ALG] });
  if (payload.type !== "sse_token") throw new Error("not an sse token");
  return payload as unknown as SseClaims;
}

export { SSE_TOKEN_MAX_AGE_SECONDS };
