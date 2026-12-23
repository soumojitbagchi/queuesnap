"use client";

import { LoadingSkeleton } from "@/app/loading-skeleton";
import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function CustomerChoice() {
  const { data: session, isPending, isRefetching, error, refetch } = authClient.useSession();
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

  if (isPending) return <div className="customer-choice"><LoadingSkeleton variant="compact" label="Checking your account…" /></div>;
  if (error) return (
    <div className="customer-choice">
      <p role="alert">We couldn&apos;t check your account. Your sign-in status is unknown; try again or open an account page.</p>
      <div className="customer-auth-links">
        <button type="button" onClick={() => void refetch()} disabled={isRefetching}>{isRefetching ? "Checking…" : "Try again"}</button>
        <Link href="/customer/sign-in">Sign in</Link>
        <Link href="/customer/sign-up">Create an account</Link>
        <Link href="/customer/guest">Continue as guest</Link>
      </div>
    </div>
  );

  return (
    <div className="customer-choice">
      {session ? (
        <>
          <p>Signed in as {session.user.name}.</p>
          <div className="customer-auth-links"><Link href="/customer/guest">Find outlets</Link><Link href="/customer/account">Your account</Link><Link href="/customer/tickets">Your tickets</Link><button type="button" onClick={signOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
          {signOutError && <p className="auth-error" role="alert">Could not sign out. Please try again.</p>}
        </>
      ) : (
        <>
          <p>An account is optional. Choose what works for you.</p>
          <div className="customer-auth-links">
            <Link href="/customer/guest">Continue as guest</Link>
            <Link href="/customer/sign-in">Sign in</Link>
            <Link href="/customer/sign-up">Create an account</Link>
          </div>
        </>
      )}
    </div>
  );
}
