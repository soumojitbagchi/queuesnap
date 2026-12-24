"use client";

import { useEffect, useState, type FormEvent } from "react";

type Details = { contactName: string; contactPhone: string; businessType: string; description: string; role: string; link: string };
type Review = { id: string; status: string; state: string | null; reviewNote: string | null; details: Details | null; hasPhoto: boolean; hasDocument: boolean; businessName: string; ownerName: string; ownerPhone: string | null; email: string; outletName: string | null; address: string | null; city: string | null; region: string | null; postalCode: string | null; countryCode: string | null; latitude: number | null; longitude: number | null; outletPhone: string | null };

export function VerificationForm({ businessId, outletId }: { businessId: string; outletId?: string }) {
  const [review, setReview] = useState<Review | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(""), [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0);
  const query = `business=${encodeURIComponent(businessId)}${outletId ? `&outlet=${encodeURIComponent(outletId)}` : ""}`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/verification?${query}`, { cache: "no-store", signal: controller.signal }).then(async response => { if (!response.ok) throw new Error(); return response.json(); }).then(data => { if (!controller.signal.aborted) { setReview(data.verification); setLoading(false); setError(""); } }).catch(() => { if (!controller.signal.aborted) { setError("Could not load verification details."); setLoading(false); } });
    return () => controller.abort();
  }, [query, attempt]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    try { const response = await fetch(`/api/verification?${query}`, { method: "POST", body: new FormData(event.currentTarget) }); const result = await response.json(); if (!response.ok) { setError(result.error || "Could not submit the request."); return; } setLoading(true); setAttempt(n => n + 1); }
    catch { setError("Could not submit. Please try again."); } finally { setBusy(false); }
  }
  return <details className="outlet-create"><summary>{outletId ? "Outlet verification" : "Business verification"}</summary>
    {loading ? <p role="status">Loading verification details…</p> : !review ? <div role="alert"><p>{error || "Verification details are unavailable."}</p><button className="business-secondary" onClick={() => { setLoading(true); setAttempt(n => n + 1); }}>Try again</button></div> : <>
      <p>Status: <strong>{review.state === "MORE_INFO" ? "More information requested" : review.state ? review.state.replace(/_/g, " ").toLowerCase() : review.status.toLowerCase()}</strong></p>
      {review.reviewNote && <p><strong>Reviewer message:</strong> {review.reviewNote}</p>}
      {review.status === "APPROVED" ? <p>This {outletId ? "outlet" : "business"} is approved.{!review.state && " It was approved without an evidence submission."}</p> : review.state === "SUBMITTED" ? <p>Your details have been submitted for review. You can return here to see the decision.</p> : <>
        <p>Submit your details for a private review. Please do not upload identity documents or sensitive numbers unless specifically requested.</p>
        {outletId && <p><strong>Outlet:</strong> {review.outletName}, {review.address}, {review.city}, {review.region} {review.postalCode}, {review.countryCode}<br />Map pin: {review.latitude}, {review.longitude} · Outlet phone: {review.outletPhone}</p>}
        <form className="owner-outlet-form" onSubmit={submit}>
          <p><strong>Business:</strong> {review.businessName}<br /><strong>Verified account email:</strong> {review.email}</p>
          <label>Contact name<input name="contactName" required maxLength={150} defaultValue={review.details?.contactName || review.ownerName} /></label>
          <label>Contact phone<input name="contactPhone" type="tel" required maxLength={32} defaultValue={review.details?.contactPhone || review.ownerPhone || ""} /></label>
          <label>Business type<input name="businessType" required maxLength={100} defaultValue={review.details?.businessType || ""} placeholder="For example, salon or repair shop" /></label>
          <label>Business description<textarea name="description" required maxLength={1000} defaultValue={review.details?.description || ""} rows={3} /></label>
          <label>Your role and connection to the business<textarea name="role" required maxLength={500} defaultValue={review.details?.role || ""} rows={3} /></label>
          <label>Website, public listing or social-media link (optional)<input name="link" type="url" maxLength={1000} defaultValue={review.details?.link || ""} placeholder="https://" /></label>
          <label>{outletId ? "Storefront photo" : "Business photo (optional)"}<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required={Boolean(outletId)} /><small>JPEG, PNG or WebP, up to 2 MB. {review.state && "Please choose the file again when resubmitting."}</small></label>
          <label>Supporting document (optional)<input name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" /><small>PDF, JPEG, PNG or WebP, up to 2 MB.</small></label>
          <button className="business-primary" disabled={busy}>{busy ? "Submitting…" : "Submit for verification"}</button>
        </form>
      </>}
      {review.state && <p>Evidence: {review.hasPhoto && <a href={`/api/verification/${review.id}/evidence?kind=photo`}>Download photo</a>} {review.hasDocument && <a href={`/api/verification/${review.id}/evidence?kind=document`}>Download document</a>}{!review.hasPhoto && !review.hasDocument && "No files uploaded."}</p>}
      {error && <p role="alert" className="auth-error">{error}</p>}
    </>}
  </details>;
}
