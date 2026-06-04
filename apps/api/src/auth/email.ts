import { env } from "../config/env";

// Pluggable email backend. The OSS default ("console") prints messages to
// stdout — including the verification link — so local dev needs no SMTP.
// Swap EMAIL_BACKEND / add backends here for hosted deployments.

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailBackend {
  send(message: EmailMessage): Promise<void>;
}

const consoleBackend: EmailBackend = {
  async send(message) {
    console.log(
      [
        "",
        "──────────────── EMAIL (console backend) ────────────────",
        `From:    ${env.DEFAULT_FROM_EMAIL}`,
        `To:      ${message.to}`,
        `Subject: ${message.subject}`,
        "",
        message.text,
        "─────────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
  },
};

const backends: Record<string, EmailBackend> = {
  console: consoleBackend,
};

export const emailBackend: EmailBackend = backends[env.EMAIL_BACKEND]!;

/** Mirrors send_verification_email: builds the {FRONTEND_URL}/verify-email?token= link. */
export async function sendVerificationEmail(
  email: string,
  fullName: string,
  token: string,
): Promise<void> {
  const verificationUrl = `${env.FRONTEND_URL}/verify-email?token=${token}`;
  await emailBackend.send({
    to: email,
    subject: "Verify your DEVERSE account",
    text: [
      `Hi ${fullName || "there"},`,
      "",
      "Welcome to DEVERSE! Please verify your email address by visiting:",
      "",
      verificationUrl,
      "",
      "This link expires in 24 hours.",
    ].join("\n"),
  });
}
