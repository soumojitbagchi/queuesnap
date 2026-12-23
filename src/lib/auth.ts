import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { sendPasswordResetEmail, sendVerificationEmail } from "@/lib/mail";
import { accounts, authVerifications, rateLimits, sessions, users } from "@/db/schema";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export const authOrigins = [process.env.BETTER_AUTH_URL_main, process.env.BETTER_AUTH_URL_backup]
  .flatMap((url) => url ? [new URL(url).origin] : []);

if (!authOrigins.length) throw new Error("BETTER_AUTH_URL_main or BETTER_AUTH_URL_backup is required");

export const auth = betterAuth({
  baseURL: { allowedHosts: authOrigins, fallback: authOrigins[0] },
  secret: requiredEnv("BETTER_AUTH_SECRET"),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: authVerifications,
      rateLimit: rateLimits,
    },
  }),
  advanced: {
    database: { generateId: "uuid" },
    ipAddress: { ipAddressHeaders: process.env.AUTH_TRUSTED_IP_HEADER ? [process.env.AUTH_TRUSTED_IP_HEADER] : [] },
  },
  user: {
    additionalFields: {
      phone: { type: "string", required: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      after(async () => {
        try {
          const [credential] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential"))).limit(1);
          if (credential) await sendPasswordResetEmail(user.email, url);
        } catch { console.error("Password reset email could not be sent."); }
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => sendVerificationEmail(user.email, url),
  },
  socialProviders: {
    google: {
      clientId: requiredEnv("google_clienet_id"),
      clientSecret: requiredEnv("google_clienet_secret"),
    },
  },
  account: { accountLinking: { enabled: false, disableImplicitLinking: true } },
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/social": { window: 60, max: 10 },
      "/send-verification-email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
      "/reset-password": { window: 60, max: 10 },
    },
  },
});
