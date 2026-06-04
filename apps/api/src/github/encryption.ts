import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "../config/env";

// Encrypts GitHub OAuth tokens at rest. The Django app used Fernet; here we use
// AES-256-GCM (the token store is internal — never part of the external
// contract — so internal consistency is what matters). Token stays in the
// `encrypted_token` column, same as Django.
//
// Format: base64( iv(12) | authTag(16) | ciphertext )

function key(): Buffer {
  const material = env.GITHUB_TOKEN_ENCRYPTION_KEY || env.SECRET_KEY;
  return createHash("sha256").update(material).digest(); // 32 bytes
}

export function encryptToken(plain: string): string {
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf-8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decryptToken(encrypted: string): string {
  if (!encrypted) return "";
  const buf = Buffer.from(encrypted, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ct = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf-8");
}
