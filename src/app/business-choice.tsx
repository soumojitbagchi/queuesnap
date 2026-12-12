"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function BusinessChoice() {
  const { data: session, isPending, error } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) setSignOutError(true);
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  if (isPending) return <div className="customer-choice"><p>Checking your account…</p></div>;
  if (error) return <div className="customer-choice"><p role="alert">Could not check your account. Please refresh and try again.</p></div>;

  return (
    <div className="customer-choice">
      {session ? (
        <>
          <p>Signed in as {session.user.name}.</p>
          <div className="customer-auth-links"><button type="button" onClick={signOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
          {signOutError && <p className="auth-error" role="alert">Could not sign out. Please try again.</p>}
        </>
      ) : (
        <>
          <p>Use your XFlow account across customer and business experiences.</p>
          <div className="customer-auth-links">
            <Link href="/business/sign-in">Sign in</Link>
            <Link href="/business/sign-up">Create an account</Link>
          </div>
        </>
      )}
    </div>
  );
}
