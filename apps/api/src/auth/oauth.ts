import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { users } from "../db/schema";
import { env } from "../config/env";
import { makeUnusablePassword } from "./password";

// Port of services/oauth_service.py. OAuth secrets stay env-configured; routes
// fall back to an error redirect when a provider is not configured.

export interface OAuthUserInfo {
  email: string | null;
  name: string;
  id: string;
  avatar: string;
}

export function getGoogleAuthUrl(): string {
  const scope =
    "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile";
  const params = new URLSearchParams({
    client_id: env.GOOGLE_OAUTH_CLIENT_ID,
    redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI,
    response_type: "code",
    scope,
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function getGithubAuthUrl(connectMode = false): string {
  const scope = connectMode
    ? "repo read:user user:email"
    : "read:user user:email";
  const params = new URLSearchParams({
    client_id: env.GITHUB_OAUTH_CLIENT_ID,
    redirect_uri: env.GITHUB_OAUTH_REDIRECT_URI,
    scope,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export async function exchangeGoogleCode(code: string): Promise<string | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_OAUTH_CLIENT_ID,
      client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
}

export async function exchangeGithubCode(code: string): Promise<string | null> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: env.GITHUB_OAUTH_CLIENT_ID,
      client_secret: env.GITHUB_OAUTH_CLIENT_SECRET,
      code,
      redirect_uri: env.GITHUB_OAUTH_REDIRECT_URI,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
}

export async function getGoogleUserInfo(
  accessToken: string,
): Promise<OAuthUserInfo | null> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    email?: string;
    name?: string;
    id?: string;
    picture?: string;
  };
  return {
    email: data.email ?? null,
    name: data.name ?? "",
    id: data.id ?? "",
    avatar: data.picture ?? "",
  };
}

export async function getGithubUserInfo(
  accessToken: string,
): Promise<OAuthUserInfo | null> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/vnd.github.v3+json",
  };
  const res = await fetch("https://api.github.com/user", { headers });
  if (!res.ok) return null;
  const userData = (await res.json()) as {
    name?: string;
    login?: string;
    id?: number | string;
    avatar_url?: string;
    email?: string;
  };

  // GitHub may hide the primary email on the profile — fetch /user/emails.
  let email: string | null = null;
  const emailsRes = await fetch("https://api.github.com/user/emails", {
    headers,
  });
  if (emailsRes.ok) {
    const emails = (await emailsRes.json()) as {
      email: string;
      primary: boolean;
    }[];
    email = emails.find((e) => e.primary)?.email ?? null;
  }
  if (!email) email = userData.email ?? null;

  return {
    email,
    name: userData.name || userData.login || "",
    id: String(userData.id ?? ""),
    avatar: userData.avatar_url ?? "",
  };
}

/** Find user by email and link the provider, or create a new active user. */
export async function linkOrCreateUser(params: {
  provider: "google" | "github";
  providerId: string;
  email: string;
  name: string;
  avatar?: string;
}): Promise<typeof users.$inferSelect> {
  const { provider, providerId, email, name, avatar } = params;
  if (!email) throw new Error("Email is required for social login.");

  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (existing) {
    // Upgrade legacy/email accounts to the social provider (account linking).
    if (!existing.auth_provider || existing.auth_provider === "email") {
      const [updated] = await db
        .update(users)
        .set({
          auth_provider: provider,
          auth_provider_id: providerId,
          is_active: true,
          avatar_url: existing.avatar_url || avatar || existing.avatar_url,
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated!;
    }
    return existing;
  }

  const [created] = await db
    .insert(users)
    .values({
      email,
      full_name: name,
      password: makeUnusablePassword(),
      auth_provider: provider,
      auth_provider_id: providerId,
      is_active: true,
      avatar_url: avatar ?? null,
    })
    .returning();
  return created!;
}
