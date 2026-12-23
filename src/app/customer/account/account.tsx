"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

export function CustomerAccount() {
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, data = new FormData(form), name = String(data.get("name") ?? "").trim(), phone = String(data.get("phone") ?? "").trim();
    if (!name || name.length > 255 || /\p{Cc}/u.test(name) || (phone && (!/^[+0-9 ()-]{7,32}$/.test(phone) || phone.replace(/\D/g, "").length < 7))) { setError("Check your name and phone number."); return; }
    setBusy(true); setMessage(""); setError("");
    try { const result = await authClient.updateUser({ name, phone }); if (result.error) setError("Could not update your details. Please try again."); else { setMessage("Your details were updated."); await refetch(); } } catch { setError("Could not connect. Please try again."); } finally { setBusy(false); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, data = new FormData(form), next = String(data.get("newPassword") ?? "");
    if (next !== data.get("confirmPassword")) { setError("The new passwords do not match."); return; }
    setBusy(true); setMessage(""); setError("");
    try { const result = await authClient.changePassword({ currentPassword: String(data.get("currentPassword") ?? ""), newPassword: next, revokeOtherSessions: true }); if (result.error) setError("Could not change the password. Check your current password, or use password recovery."); else { form.reset(); setMessage("Password changed. Other sessions were signed out."); } } catch { setError("Could not connect. Please try again."); } finally { setBusy(false); }
  }
  if (isPending) return <p role="status">Loading your account…</p>;
  if (sessionError) return <div role="alert"><p>Could not check your account.</p><button type="button" className="business-secondary" onClick={() => void refetch()}>Try again</button></div>;
  if (!session) return <p>Sign in to manage your account. <Link href="/customer/sign-in">Sign in</Link></p>;
  return <div className="customer-account"><h1>Your account</h1><p>{session.user.email} {session.user.emailVerified ? "· Verified" : "· Email not verified"}</p>{!session.user.emailVerified && <p><Link href="/customer/verify-email">Verify your email</Link></p>}{message && <p role="status" className="business-success">{message}</p>}{error && <p role="alert" className="auth-error">{error}</p>}
    <form className="owner-outlet-form" onSubmit={save} key={session.user.id}><h2>Your details</h2><label>Name<input name="name" required maxLength={255} defaultValue={session.user.name} /></label><label>Phone number <span>Optional</span><input name="phone" type="tel" maxLength={32} defaultValue={session.user.phone ?? ""} /></label><button type="submit" className="business-primary" disabled={busy}>Save details</button></form>
    <form className="owner-outlet-form" onSubmit={changePassword}><h2>Change password</h2><p>For email and password accounts.</p><label>Current password<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label><label>New password<input name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label><label>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label><button type="submit" className="business-secondary" disabled={busy}>Change password</button></form>
  </div>;
}
