"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

function OAuthError() {
  const searchParams = useSearchParams();
  return searchParams.has("oauth_error")
    ? <p className="auth-error" role="alert">Could not continue with Google. Try your original sign-in method.</p>
    : null;
}

export function AuthPage({ mode, experience = "customer" }: { mode: "sign-in" | "sign-up"; experience?: "customer" | "business" }) {
  const isSignUp = mode === "sign-up";
  const isBusiness = experience === "business";
  const basePath = isBusiness ? "/business" : "/customer";
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [dismissedOAuthError, setDismissedOAuthError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setDismissedOAuthError(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    try {
      const result = isSignUp
        ? await authClient.signUp.email({
            name: String(form.get("name") ?? "").trim(),
            email,
            password,
            phone: String(form.get("phone") ?? "").trim() || undefined,
            callbackURL: `${basePath}/verify-email?verified=1`,
          })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(isSignUp
          ? "Could not create an account. Check your details or use your original sign-in method."
          : "Could not sign in. Check your details or use your original sign-in method.");
      } else {
        router.replace(isSignUp ? `${basePath}/verify-email` : basePath);
        router.refresh();
      }
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleGoogle() {
    if (pending) return;
    setPending(true);
    setError("");
    setDismissedOAuthError(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: basePath,
        errorCallbackURL: `${basePath}/sign-in?oauth_error=1`,
      });
      if (result.error) {
        setError("Could not continue with Google. Try your original sign-in method.");
        setPending(false);
      }
    } catch {
      setError("Could not connect. Please try again.");
      setPending(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-intro">
        <span className="auth-mark" aria-hidden="true">✳</span>
        <p className="auth-overline">XFlow for {isBusiness ? "business" : "customers"}</p>
        <h1 id="auth-title">{isBusiness ? (isSignUp ? "Make more time for business." : "Welcome back to business.") : (isSignUp ? "A little more time for you." : "Welcome back.")}</h1>
        <p>{isBusiness ? (isSignUp ? "Create your XFlow account to get started." : "Sign in with your XFlow account to continue.") : (isSignUp ? "Create an account for an easier way to wait." : "Sign in to pick up where you left off.")}</p>
        {isBusiness && <p>Your XFlow account is shared across experiences.</p>}
      </div>

      {error ? <p className="auth-error" role="alert">{error}</p> : !dismissedOAuthError && <Suspense fallback={null}><OAuthError /></Suspense>}
      <form className="auth-fields" method="post" onSubmit={handleSubmit}>
        {isSignUp && (
          <div className="auth-field">
            <label htmlFor="name">Full name</label>
            <input id="name" name="name" type="text" autoComplete="name" placeholder="Your name" required maxLength={255} />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={255} />
        </div>
        {isSignUp && (
          <div className="auth-field">
            <label htmlFor="phone">Phone number <span>Optional</span></label>
            <input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="Your phone number" maxLength={32} />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete={isSignUp ? "new-password" : "current-password"} placeholder={isSignUp ? "Create a password" : "Enter your password"} required minLength={isSignUp ? 8 : undefined} maxLength={128} />
        </div>
        <button className="auth-primary" type="submit" disabled={pending}>
          {pending ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>
      {!isSignUp && <p className="auth-alternate"><Link href={`${basePath}/forgot-password`}>Forgot password?</Link> · <Link href={`${basePath}/verify-email`}>Verify email</Link></p>}

      <div className="auth-divider"><span />or<span /></div>
      <button className="auth-google" type="button" disabled={pending} onClick={handleGoogle}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.19 3.32v2.77h3.55c2.08-1.91 3.28-4.73 3.28-8.1Z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.55-2.77c-.98.66-2.23 1.06-3.73 1.06-2.87 0-5.3-1.94-6.17-4.54H2.18v2.84A11 11 0 0 0 12 23Z" />
          <path fill="#FBBC05" d="M5.83 14.1A6.61 6.61 0 0 1 5.48 12c0-.73.13-1.44.35-2.1V7.06H2.18a11 11 0 0 0 0 9.88l3.65-2.84Z" />
          <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.58 10.58 0 0 0 12 1a11 11 0 0 0-9.82 6.06L5.83 9.9C6.7 7.3 9.13 5.36 12 5.36Z" />
        </svg>
        Continue with Google
      </button>
      {!isBusiness && <p className="auth-guest"><Link href="/customer/guest">Continue as guest <span aria-hidden="true">→</span></Link><span>No account needed</span></p>}
      <p className="auth-alternate">
        {isSignUp ? "Already have an account?" : "New to XFlow?"}{" "}
        <Link href={`${basePath}/${isSignUp ? "sign-in" : "sign-up"}`}>{isSignUp ? "Sign in" : "Create an account"}</Link>
      </p>
    </section>
  );
}
