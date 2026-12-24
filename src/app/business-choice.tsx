"use client";

import { StaffQrOutlets } from "@/app/staff-qr-outlets";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Business = {
  id: string;
  name: string;
  status: string;
  verificationStatus: string | null;
};

type BusinessList =
  | { state: "loading" }
  | { state: "error"; userId: string; message: string }
  | { state: "ready"; userId: string; businesses: Business[] };

function isBusiness(value: unknown): value is Business {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.status === "string" && (typeof item.verificationStatus === "string" || item.verificationStatus === null);
}

function label(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function BusinessChoice() {
  const { data: session, isPending, isRefetching, error, refetch } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [businessList, setBusinessList] = useState<BusinessList>({ state: "loading" });
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [reload, setReload] = useState(0);
  const userId = session?.user.id;
  const verified = session?.user.emailVerified === true;
  const currentList: BusinessList = businessList.state !== "loading" && businessList.userId !== userId
    ? { state: "loading" }
    : businessList;

  useEffect(() => {
    if (!userId || !verified) return;
    const controller = new AbortController();
    const ownerId = userId;
    async function loadBusinesses() {
      setBusinessList({ state: "loading" });
      try {
        const response = await fetch("/api/businesses", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Request failed");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("businesses" in data) ||
            !Array.isArray(data.businesses) || !data.businesses.every(isBusiness)) {
          throw new Error("Invalid response");
        }
        if (!controller.signal.aborted) setBusinessList({ state: "ready", userId: ownerId, businesses: data.businesses });
      } catch {
        if (!controller.signal.aborted) {
          setBusinessList({ state: "error", userId: ownerId, message: "Could not load your businesses. Please try again." });
        }
      }
    }
    void loadBusinesses();
    return () => controller.abort();
  }, [userId, verified, reload]);

  const refreshSession = useCallback(() => {
    void refetch({ query: { disableCookieCache: true } });
  }, [refetch]);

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

  async function registerBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const businessName = name.trim();
    if (!businessName || submitting) return;
    if (Array.from(businessName).length > 150 || /\p{Cc}/u.test(businessName)) {
      setSubmitError("Enter a business name of up to 150 characters without control characters.");
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    setSubmitted(false);
    try {
      const response = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: businessName }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          setSubmitError("Your session may have expired. Please sign in again.");
        } else if (response.status === 403) {
          setSubmitError("Could not confirm your account or request. Check your email verification and try again.");
          refreshSession();
        } else {
          setSubmitError("Could not register your business. Check the name and try again.");
        }
        return;
      }
      setName("");
      setSubmitted(true);
      setBusinessList({ state: "loading" });
      setReload((current) => current + 1);
    } catch {
      setSubmitError("Could not register your business. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (isPending) return <div className="customer-choice"><LoadingSkeleton variant="compact" label="Checking your account…" /></div>;
  if (error) return (
    <div className="customer-choice">
      <p role="alert">We couldn&apos;t check your account. Your sign-in status is unknown; try again or open an account page.</p>
      <div className="customer-auth-links">
        <button type="button" onClick={refreshSession} disabled={isRefetching}>{isRefetching ? "Checking…" : "Try again"}</button>
        <Link href="/business/sign-in">Sign in</Link>
        <Link href="/business/sign-up">Create an account</Link>
      </div>
    </div>
  );

  return (
    <div className="customer-choice business-choice">
      {session ? (
        <>
          <div className="business-account">
            <p>Signed in as <strong>{session.user.name}</strong> <span>({session.user.email})</span></p>
            <button type="button" onClick={signOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button>
          </div>
          {signOutError && <p className="auth-error" role="alert">Could not sign out. Please try again.</p>}
          <p><Link href="/review">Reviewer dashboard</Link> (authorized reviewers only)</p>
          {verified && userId && <StaffQrOutlets userId={userId} />}
          {!verified ? (
            <section className="business-panel" aria-labelledby="verify-heading">
              <h2 id="verify-heading">Verify your email to continue</h2>
              <p>You&apos;re signed in, but your email address has not been verified. Verify it before registering a business.</p>
              <div className="business-actions">
                <Link className="business-primary" href="/business/verify-email">Verify email</Link>
                <button type="button" className="business-secondary" onClick={refreshSession} disabled={isRefetching}>{isRefetching ? "Checking…" : "I’ve verified my email"}</button>
              </div>
            </section>
          ) : (
            <section className="business-panel" aria-labelledby="businesses-heading">
              <h2 id="businesses-heading">Your businesses</h2>
              {submitted && <p className="business-success" role="status">Business registered. Open its dashboard to submit verification details.</p>}
              {currentList.state === "loading" && <LoadingSkeleton variant="list" label="Loading your businesses…" />}
              {currentList.state === "error" && <><p role="alert">{currentList.message}</p><button type="button" className="business-secondary" onClick={() => setReload((current) => current + 1)}>Try again</button></>}
              {currentList.state === "ready" && (
                <>
                  {currentList.businesses.length === 0 ? <p>You haven&apos;t registered a business yet.</p> : (
                    <ul className="business-list">
                      {currentList.businesses.map((business) => (
                        <li key={business.id}>
                          <strong>{business.name}</strong>
                          <span>Status: {label(business.status)}</span>
                          <span>Verification: {business.verificationStatus === null ? "Unavailable" : label(business.verificationStatus)}</span>
                          <Link className="business-dashboard-link" href={`/business/${encodeURIComponent(business.id)}`}>Open dashboard <span aria-hidden="true">→</span></Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form className="business-form" onSubmit={registerBusiness}>
                    <label htmlFor="business-name">Business name</label>
                    <input id="business-name" name="name" value={name} onChange={(event) => setName(event.target.value)} required placeholder="Enter your business name" />
                    <button type="submit" className="business-primary" disabled={submitting || !name.trim()}>{submitting ? "Registering…" : "Register business"}</button>
                    {submitError && <p className="auth-error" role="alert">{submitError}</p>}
                  </form>
                </>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <p>Sign in or create a shared XFlow account, verify your email, then register your business for review.</p>
          <div className="customer-auth-links">
            <Link href="/business/sign-in">Sign in</Link>
            <Link href="/business/sign-up">Create an account</Link>
          </div>
        </>
      )}
    </div>
  );
}
