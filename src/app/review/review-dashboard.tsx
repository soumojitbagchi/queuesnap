"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { authClient } from "@/lib/auth-client";

type Review = { id: string; type: string; details: { contactName: string; contactPhone: string; businessType: string; description: string; role: string; link: string }; businessName: string; ownerEmail: string; outletName: string | null; address: string | null; city: string | null; region: string | null; postalCode: string | null; countryCode: string | null; latitude: number | null; longitude: number | null; outletPhone: string | null; submittedAt: string; hasPhoto: boolean; hasDocument: boolean };

export function ReviewDashboard() {
  const { data: session, isPending } = authClient.useSession();
  const [reviews, setReviews] = useState<{ userId: string; items: Review[] } | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(""), [reload, setReload] = useState(0), [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => { if (!session?.user.id) return; const controller = new AbortController(); fetch("/api/reviews", { cache: "no-store", signal: controller.signal }).then(async response => { if (response.status === 403) throw new Error("This account does not have reviewer access."); if (!response.ok) throw new Error("Could not load reviews."); return response.json(); }).then(data => { if (!controller.signal.aborted) { setReviews({ userId: session.user.id, items: data.reviews }); setError(""); } }).catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message); }); return () => controller.abort(); }, [session?.user.id, reload]);
  async function decide(id: string, action: "APPROVED" | "MORE_INFO" | "REJECTED") {
    const note = notes[id]?.trim() || ""; if (action !== "APPROVED" && !note) { setError("Enter a message for the owner before requesting information or rejecting."); return; }
    setBusy(id); setError("");
    try { const response = await fetch("/api/reviews", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action, note }) }); const result = await response.json(); if (!response.ok) { setError(result.error || "Could not save the decision."); return; } setReload(n => n + 1); }
    catch { setError("Could not save the decision. Please refresh and try again."); } finally { setBusy(""); }
  }
  if (isPending) return <LoadingSkeleton variant="dashboard" label="Checking your account…" />;
  if (!session) return <section className="owner-state"><h1>Reviewer sign in</h1><p>Sign in with an authorized reviewer account.</p><Link href="/business/sign-in" className="business-primary">Sign in</Link></section>;
  const visible = reviews?.userId === session.user.id ? reviews.items : null;
  return <><h1>Verification reviews</h1><p>Review submitted business and outlet details. Evidence is private to the owner and authorized reviewers.</p>{error && <p role="alert" className="auth-error">{error}</p>}{!visible && !error && <LoadingSkeleton variant="list" label="Loading requests…" />}{visible?.length === 0 && <p>No submitted reviews are waiting.</p>}{visible?.map(review => <section className="owner-dashboard-panel review-card" key={review.id}>
    <p>{review.type === "OUTLET" ? "Outlet review" : "Business review"} · Submitted {new Date(review.submittedAt).toLocaleDateString()}</p><h2>{review.outletName || review.businessName}</h2><p><strong>Business:</strong> {review.businessName} · {review.details.businessType}</p>
    <p><strong>Owner contact:</strong> {review.details.contactName} · {review.ownerEmail} · {review.details.contactPhone}</p><p><strong>Description:</strong> {review.details.description}</p><p><strong>Connection:</strong> {review.details.role}</p>
    {review.details.link && <p><strong>Public link:</strong> <a href={review.details.link} target="_blank" rel="noreferrer noopener">Open submitted link</a></p>}
    {review.outletName && <p><strong>Outlet:</strong> {review.address}, {review.city}, {review.region} {review.postalCode}, {review.countryCode}<br /><strong>Pin:</strong> {review.latitude}, {review.longitude} · <strong>Phone:</strong> {review.outletPhone}</p>}
    <p>{review.hasPhoto && <a href={`/api/verification/${review.id}/evidence?kind=photo`}>Download storefront photo</a>} {review.hasDocument && <a href={`/api/verification/${review.id}/evidence?kind=document`}>Download supporting document</a>}{!review.hasPhoto && !review.hasDocument && "No evidence files submitted."}</p>
    <label>Message to owner <textarea className="review-note" value={notes[review.id] ?? ""} onChange={event => setNotes(previous => ({ ...previous, [review.id]: event.target.value }))} maxLength={1000} rows={3} placeholder="Required when requesting information or rejecting" /></label>
    <div className="review-actions"><button className="business-primary" disabled={Boolean(busy)} onClick={() => void decide(review.id, "APPROVED")}>Approve</button><button className="business-secondary" disabled={Boolean(busy)} onClick={() => void decide(review.id, "MORE_INFO")}>Request more information</button><button className="business-secondary" disabled={Boolean(busy)} onClick={() => void decide(review.id, "REJECTED")}>Reject</button></div>
    </section>)}</>;
}
