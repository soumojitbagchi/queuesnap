"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

function VerificationContent({ experience }: { experience: "customer" | "business" }) {
  const basePath = `/${experience}`;
  const searchParams = useSearchParams();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const verificationError = searchParams.has("error");
  const verified = searchParams.has("verified") && !verificationError;

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setSent(false);
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: `${basePath}/verify-email?verified=1`,
      });
      if (result.error) setError("Could not send a verification email. Please try again later.");
      else setSent(true);
    } catch {
      setError("Could not send a verification email. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="verification-title">
      <div className="auth-intro">
        <span className="auth-mark" aria-hidden="true">✳</span>
        <p className="auth-overline">XFlow for {experience}</p>
        <h1 id="verification-title">{verified ? "Email verification complete." : "Check your email."}</h1>
        <p>{verified ? "You can continue to XFlow." : "If you have just signed up, check your inbox for a verification link. The link expires after one hour."}</p>
      </div>
      {verificationError && <p className="auth-error" role="alert">This verification link is invalid or has expired. Request a new one below.</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {sent && <p role="status">If this address has an unverified account, a verification email has been sent. Check your inbox and spam folder.</p>}
      {!verified && !session?.user.emailVerified && (
        <form className="auth-fields" method="post" onSubmit={handleResend}>
          <div className="auth-field">
            <label htmlFor="verification-email">Email address</label>
            <input key={session?.user.email ?? "anonymous"} id="verification-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={session?.user.email ?? ""} readOnly={!!session?.user} required maxLength={255} />
          </div>
          <button className="auth-primary" type="submit" disabled={pending || sessionPending}>
            {pending ? "Sending…" : "Resend verification email"}
          </button>
        </form>
      )}
      <p className="auth-alternate"><Link href={basePath}>Continue to {experience}</Link></p>
    </section>
  );
}

export function VerificationPage({ experience }: { experience: "customer" | "business" }) {
  return <Suspense fallback={null}><VerificationContent experience={experience} /></Suspense>;
}
