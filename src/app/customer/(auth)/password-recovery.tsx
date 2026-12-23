"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { LoadingSkeleton } from "@/app/loading-skeleton";

type Props = { experience: "customer" | "business"; mode: "request" | "reset" };
function RecoveryContent({ experience, mode }: Props) {
  const params = useSearchParams();
  const base = `/${experience}`;
  const token = params.get("token");
  const invalid = params.has("error") || !token || token.length > 512;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setError("");
    if (mode === "reset" && (invalid || data.get("password") !== data.get("confirm"))) { setError(invalid ? "This reset link is invalid or has expired. Request a new link." : "The passwords do not match."); return; }
    setBusy(true);
    try {
      const result = mode === "request"
        ? await authClient.requestPasswordReset({ email: String(data.get("email") ?? "").trim(), redirectTo: `${base}/reset-password` })
        : await authClient.resetPassword({ newPassword: String(data.get("password") ?? ""), token: token! });
      if (result.error) setError(mode === "request" ? "Could not request a reset. Please try again later." : "This link may be invalid or expired, or the password may not meet the requirements. Request another link if needed.");
      else setDone(true);
    } catch { setError("Could not connect. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="auth-card" aria-labelledby="recovery-title"><div className="auth-intro"><span className="auth-mark" aria-hidden="true">✳</span><p className="auth-overline">XFlow account</p><h1 id="recovery-title">{mode === "request" ? "Reset your password." : "Choose a new password."}</h1><p>{mode === "request" ? "Enter the email address used for your account." : "Use at least 8 characters for your new password."}</p></div>
    {done ? <p role="status">{mode === "request" ? "If an eligible account exists, a reset link will be sent. Check your inbox and spam folder." : "Your password has been reset. Sign in with your new password."}</p> : mode === "reset" && invalid ? <p role="alert" className="auth-error">This reset link is invalid or has expired. Request a new link.</p> : <form className="auth-fields" method="post" onSubmit={submit}>{mode === "request" ? <div className="auth-field"><label htmlFor="recovery-email">Email address</label><input id="recovery-email" name="email" type="email" autoComplete="email" required maxLength={255} /></div> : <><div className="auth-field"><label htmlFor="new-password">New password</label><input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></div><div className="auth-field"><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></div></>}{error && <p role="alert" className="auth-error">{error}</p>}<button className="auth-primary" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "request" ? "Send reset link" : "Reset password"}</button></form>}
    <p className="auth-alternate">{mode === "reset" && !done && <><Link href={`${base}/forgot-password`}>Request a new link</Link> · </>}<Link href={`${base}/sign-in`}>Back to sign in</Link></p>
  </section>;
}
export function PasswordRecovery(props: Props) { return <Suspense fallback={<LoadingSkeleton variant="auth" label="Loading account page…" />}><RecoveryContent {...props} /></Suspense>; }
