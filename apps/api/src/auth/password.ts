import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

// Django-compatible PBKDF2 password hashing so users created by either the
// Django backend or this API authenticate interchangeably.
// Encoded form: pbkdf2_sha256$<iterations>$<salt>$<base64(hash)>
// (Django's default hasher — no PASSWORD_HASHERS override exists.)

const ALGORITHM = "pbkdf2_sha256";
const DIGEST = "sha256";
const KEY_LEN = 32; // dklen for sha256 (Django uses the digest size)
const DEFAULT_ITERATIONS = 600_000;
// Django's UNUSABLE_PASSWORD_PREFIX — set for OAuth/passwordless accounts.
const UNUSABLE_PREFIX = "!";
const SALT_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// Mirrors Django get_random_string: random [a-zA-Z0-9] of the given length.
function randomString(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SALT_CHARS[bytes[i]! % SALT_CHARS.length];
  }
  return out;
}

function pbkdf2(password: string, salt: string, iterations: number): string {
  return pbkdf2Sync(password, salt, iterations, KEY_LEN, DIGEST).toString(
    "base64",
  );
}

export function hashPassword(
  password: string,
  iterations = DEFAULT_ITERATIONS,
): string {
  const salt = randomString(12);
  const hash = pbkdf2(password, salt, iterations);
  return `${ALGORITHM}$${iterations}$${salt}$${hash}`;
}

// Django set_unusable_password(): '!' + 40 random chars. Never verifies.
export function makeUnusablePassword(): string {
  return UNUSABLE_PREFIX + randomString(40);
}

export function isUsablePassword(encoded: string | null | undefined): boolean {
  return !!encoded && !encoded.startsWith(UNUSABLE_PREFIX);
}

export function verifyPassword(password: string, encoded: string): boolean {
  if (!isUsablePassword(encoded)) return false;

  const parts = encoded.split("$");
  if (parts.length !== 4) return false;
  const [algorithm, iterationsStr, salt, expected] = parts as [
    string,
    string,
    string,
    string,
  ];
  if (algorithm !== ALGORITHM) return false;

  const iterations = Number.parseInt(iterationsStr, 10);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;

  const actual = pbkdf2(password, salt, iterations);
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  // timingSafeEqual throws on length mismatch — guard first.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
