"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

type Staff = { id: string; name: string; isActive: boolean; assignmentActive: boolean; availability: string | null };

export function StaffRoster({ businessId, outletId }: { businessId: string; outletId: string }) {
  const url = `/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}/staff`;
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const requestId = useRef("");
  const submittedName = useRef("");
  const load = useCallback(async () => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Staff could not be loaded. Please retry.");
    const result = await response.json();
    if (!Array.isArray(result.staff)) throw new Error("Staff could not be loaded. Please retry.");
    setStaff(result.staff);
  }, [url]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { void load().catch(() => { if (active) setError("Staff could not be loaded. Please retry."); }); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget;
    const clean = String(new FormData(form).get("name") ?? "").trim();
    if (!clean) { setError("Enter the staff member’s name."); return; }
    if (requestId.current && submittedName.current !== clean) { setError("Retry the previous name first to confirm whether it was saved."); return; }
    if (!requestId.current) {
      if (!window.crypto?.randomUUID) { setError("A secure browser connection is required."); return; }
      requestId.current = window.crypto.randomUUID(); submittedName.current = clean;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: clean, requestId: requestId.current }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 400 || response.status === 409) { requestId.current = ""; submittedName.current = ""; }
        setError(typeof result.error === "string" ? result.error : "Staff could not be added."); return;
      }
      requestId.current = ""; submittedName.current = ""; form.reset();
      setMessage("Staff member added. Their availability and account access are not configured yet.");
      await load().catch(() => setError("Staff was added, but the list could not be refreshed."));
    } catch { setError("Could not confirm the request. Retry using the same name."); }
    finally { setBusy(false); }
  }
  async function rename(event: FormEvent<HTMLFormElement>, staffId: string) {
    event.preventDefault(); if (busy) return;
    const nextName = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (!nextName) { setError("Enter the staff member’s name."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nextName, staffId }) });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || "Staff could not be updated."); }
      setMessage("Staff name updated.");
      await load().catch(() => setError("Staff was updated, but the list could not be refreshed."));
    } catch (error) { setError(error instanceof Error ? error.message : "Staff could not be updated."); }
    finally { setBusy(false); }
  }
  return <details className="outlet-hours-editor"><summary>Staff roster</summary>
    <p>Add people who work at this outlet. Adding a name does not grant account access.</p>
    {error && <p className="auth-error" role="alert">{error} {!staff && <button type="button" onClick={() => void load().then(() => setError(""), () => setError("Staff could not be loaded. Please retry."))}>Retry</button>}</p>}
    {message && <p className="business-success" role="status">{message}</p>}
    {staff && (staff.length ? <ul>{staff.map(person => <li key={`${person.id}:${person.name}`}><strong>{person.name}</strong>{!person.isActive || !person.assignmentActive ? " · Inactive" : person.availability ? ` · ${person.availability.replace(/_/g, " ").toLowerCase()}` : " · Availability not set"}<form className="owner-outlet-form" onSubmit={event => void rename(event, person.id)}><label>Update name for {person.name}<input name="name" defaultValue={person.name} maxLength={100} required /></label><button className="business-secondary" disabled={busy}>Save name</button></form></li>)}</ul> : <p>No staff have been added at this outlet.</p>)}
    <form className="owner-outlet-form" onSubmit={submit}><label>Staff name<input name="name" maxLength={100} required /></label><button className="business-secondary" disabled={busy || !staff}>{busy ? "Adding…" : "Add staff member"}</button></form>
  </details>;
}
