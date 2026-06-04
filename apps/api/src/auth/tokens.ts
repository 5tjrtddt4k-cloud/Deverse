import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { emailVerificationTokens, users } from "../db/schema";

// Port of EmailVerificationToken (apps/authentications/models.py).
const EXPIRY_HOURS = 24;

/** create_for_user: delete any existing token, then issue a fresh 24h token. */
export async function createVerificationToken(userId: string): Promise<string> {
  await db
    .delete(emailVerificationTokens)
    .where(eq(emailVerificationTokens.user_id, userId));

  const token = randomBytes(32).toString("base64url"); // ~ secrets.token_urlsafe(32)
  const expiresAt = new Date(
    Date.now() + EXPIRY_HOURS * 3600 * 1000,
  ).toISOString();

  await db.insert(emailVerificationTokens).values({
    user_id: userId,
    token,
    expires_at: expiresAt,
  });
  return token;
}

export type VerifyResult =
  | { ok: true; alreadyVerified: boolean }
  | { ok: false; reason: "invalid" | "expired" };

/** verify(): validate token, mark verified, and activate the user. */
export async function verifyEmailToken(token: string): Promise<VerifyResult> {
  const record = await db.query.emailVerificationTokens.findFirst({
    where: eq(emailVerificationTokens.token, token),
  });
  if (!record) return { ok: false, reason: "invalid" };

  if (record.verified_at) return { ok: true, alreadyVerified: true };

  if (new Date() > new Date(record.expires_at)) {
    return { ok: false, reason: "expired" };
  }

  const now = new Date().toISOString();
  await db
    .update(emailVerificationTokens)
    .set({ verified_at: now })
    .where(eq(emailVerificationTokens.id, record.id));
  await db
    .update(users)
    .set({ is_active: true })
    .where(eq(users.id, record.user_id));

  return { ok: true, alreadyVerified: false };
}
