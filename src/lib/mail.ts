import "server-only";

import nodemailer from "nodemailer";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required to send email`);
  return value;
}

async function sendAccountEmail(email: string, subject: string, text: string) {
  const host = requiredEnv("SMTP_HOST");
  const port = Number(requiredEnv("SMTP_PORT"));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number");
  }
  const secure = process.env.SMTP_SECURE;
  if (secure !== "true" && secure !== "false") {
    throw new Error("SMTP_SECURE must be true or false");
  }
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: secure === "true",
    // Do not silently send credentials over an unencrypted connection.
    requireTLS: secure === "false",
    auth: { user: requiredEnv("SMTP_USER"), pass: requiredEnv("SMTP_PASSWORD") },
  });

  await transport.sendMail({
    from: requiredEnv("SMTP_FROM"),
    to: email,
    subject,
    text,
  });
}

export async function sendVerificationEmail(email: string, url: string) {
  return sendAccountEmail(email, "Verify your XFlow email address", `Verify your email address by opening this link:\n\n${url}\n\nThis link expires in one hour. If you didn't create an account, you can ignore this email.`);
}

export async function sendPasswordResetEmail(email: string, url: string) {
  return sendAccountEmail(email, "Reset your XFlow password", `Reset your password by opening this link:\n\n${url}\n\nThis link expires in one hour. If you did not request a reset, you can ignore this email.`);
}

export async function sendReviewDecisionEmail(email: string, url: string) {
  return sendAccountEmail(email, "Your XFlow verification has been updated", `Your business verification status has changed. Sign in to your business dashboard to see the decision:\n\n${url}`);
}
