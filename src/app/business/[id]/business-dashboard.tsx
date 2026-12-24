"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { OutletSetup } from "../../outlet-setup";
import { VerificationForm } from "@/app/verification-form";
import { fetchBusinessDetails } from "@/lib/fetch-business-details";

type Business = { id: string; name: string; status: string; verificationStatus: string | null };
type LoadState = { kind: "loading" } | { kind: "ready"; userId: string; requestedId: string; business: Business } | { kind: "unavailable"; userId: string; requestedId: string } | { kind: "error"; userId: string; requestedId: string };

function isBusiness(value: unknown): value is Business {
  if (!value || typeof value !== "object") return false;
  const b = value as Record<string, unknown>;
  return typeof b.id === "string" && typeof b.name === "string" && typeof b.status === "string" && (typeof b.verificationStatus === "string" || b.verificationStatus === null);
}

export function BusinessDashboard({ id }: { id: string }) {
  const { data: session, isPending, isRefetching, error: sessionError, refetch } = authClient.useSession();
  const userId = session?.user.id;
  const verified = session?.user.emailVerified === true;
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!userId || !verified) return;
    const ownerId = userId, controller = new AbortController();
    fetchBusinessDetails(id, controller.signal).then(async response => {
      if (response.status === 404 || response.status === 403) { if (!controller.signal.aborted) setState({ kind: "unavailable", userId: ownerId, requestedId: id }); return; }
      if (!response.ok) throw new Error();
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("business" in body) || !isBusiness(body.business) || body.business.id !== id) throw new Error();
      if (!controller.signal.aborted) setState({ kind: "ready", userId: ownerId, requestedId: id, business: body.business });
    }).catch(() => { if (!controller.signal.aborted) setState({ kind: "error", userId: ownerId, requestedId: id }); });
    return () => controller.abort();
  }, [id, userId, verified, attempt]);

  if (isPending) return <LoadingSkeleton variant="dashboard" label="Checking your account…" />;
  if (sessionError) return <section className="owner-state" role="alert"><h1>Couldn’t check your account</h1><p>Try again to see your business.</p><button type="button" className="business-secondary" disabled={isRefetching} onClick={() => void refetch({ query: { disableCookieCache: true } })}>Try again</button></section>;
  if (!session) return <section className="owner-state"><h1>Sign in to continue</h1><p>Use the account that owns this business.</p><Link href="/business/sign-in" className="business-primary">Sign in</Link></section>;
  if (!verified) return <section className="owner-state"><h1>Verify your email</h1><p>Verify your account email before accessing your business.</p><Link href="/business/verify-email" className="business-primary">Verify email</Link></section>;
  if (state.kind === "loading" || state.userId !== userId || state.requestedId !== id) return <LoadingSkeleton variant="dashboard" label="Loading your business…" />;
  if (state.kind === "unavailable") return <section className="owner-state"><h1>Business unavailable</h1><p>This business could not be found or isn’t available to this account.</p><Link href="/business" className="business-secondary">Your businesses</Link></section>;
  if (state.kind === "error") return <section className="owner-state" role="alert"><h1>Couldn’t load your business</h1><p>The connection may be temporarily unavailable. Please try again.</p><button type="button" className="business-secondary" onClick={() => { setState({ kind: "loading" }); setAttempt(n => n + 1); }}>Try again</button></section>;
  const b = state.business;
  const review = b.verificationStatus?.replace(/_/g, " ").toLowerCase() ?? "unavailable";
  const canCreate = b.status === "ACTIVE" && ["PENDING", "UNDER_REVIEW", "APPROVED"].includes(b.verificationStatus ?? "");
  return <><section className="owner-dashboard-hero"><p>Your business</p><h1>{b.name}</h1><div className="owner-status"><span>Business: {b.status.toLowerCase()}</span><span>Review: {review}</span></div></section><div className="owner-dashboard-grid"><section className="owner-dashboard-panel"><div className="owner-dashboard-heading"><div><p>Set up your locations</p><h2>Outlets and services</h2></div></div><OutletSetup key={`${userId}:${b.id}`} businessId={b.id} canCreate={canCreate} /></section><aside className="owner-dashboard-aside"><h2>Review and access</h2><VerificationForm businessId={b.id} /><p>You can prepare outlets and services while an eligible business or outlet is under review.</p><p>Customer discovery and queue opening require both business and outlet approval.</p></aside></div></>;
}
