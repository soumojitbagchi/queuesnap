"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Entry = { closed: boolean; opening: string | null; closing: string | null };
type Weekly = Entry & { day: number };
type Exception = Entry & { date: string; reason: string | null };
type Hours = { timezone: string; weekly: Weekly[]; exceptions: Exception[] };
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function OutletHours({ businessId, outletId }: { businessId: string; outletId: string }) {
  const url = `/api/businesses/${encodeURIComponent(businessId)}/outlets/${encodeURIComponent(outletId)}/hours`;
  const [hours, setHours] = useState<Hours | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(0);
  const [date, setDate] = useState("");
  const [closed, setClosed] = useState(false);
  const [opening, setOpening] = useState("09:00");
  const [closing, setClosing] = useState("17:00");
  const [reason, setReason] = useState("");
  const refresh = useCallback(async () => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!Array.isArray(data.hours?.weekly) || !Array.isArray(data.hours?.exceptions)) throw new Error();
    setHours(data.hours);
  }, [url]);
  useEffect(() => { let active = true; const timer = setTimeout(() => { void refresh().catch(() => { if (active) setError("Hours could not be loaded. Please retry."); }); }, 0); return () => { active = false; clearTimeout(timer); }; }, [refresh]);
  async function submit(event: FormEvent<HTMLFormElement>, kind: "weekly" | "exception") {
    event.preventDefault();
    if (!closed && opening === closing) { setError("Opening and closing times must differ."); return; }
    if (!closed && hours) {
      const neighboring = (offset: number): Entry | undefined => {
        if (kind === "weekly") return hours.weekly.find(item => item.day === (day + offset + 7) % 7);
        const target = new Date(`${date}T00:00:00Z`);
        if (Number.isNaN(target.getTime())) return undefined;
        target.setUTCDate(target.getUTCDate() + offset);
        const key = target.toISOString().slice(0, 10);
        return hours.exceptions.find(item => item.date === key) ?? hours.weekly.find(item => item.day === target.getUTCDay());
      };
      const previous = neighboring(-1), next = neighboring(1);
      const overlapsPrevious = previous && !previous.closed && previous.opening && previous.closing && previous.closing.slice(0, 5) < previous.opening.slice(0, 5) && previous.closing.slice(0, 5) > opening;
      const overlapsNext = closing < opening && next && !next.closed && next.opening && next.opening.slice(0, 5) < closing;
      if ((overlapsPrevious || overlapsNext) && !window.confirm("These hours overlap another opening. Both intervals will count as open. Save anyway?")) return;
    }
    setBusy(true); setError(""); setMessage("");
    const body = { kind, ...(kind === "weekly" ? { day } : { date, reason: reason.trim() || null }), closed, opening: closed ? null : opening, closing: closed ? null : closing };
    try {
      const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || "Hours could not be saved."); }
      await refresh(); setMessage("Hours saved.");
    } catch (error) { setError(error instanceof Error ? error.message : "Hours could not be saved."); }
    finally { setBusy(false); }
  }
  async function remove(date: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date }) });
      if (!response.ok) throw new Error("Exception could not be removed.");
      await refresh(); setMessage("Exception removed.");
    } catch (error) { setError(error instanceof Error ? error.message : "Exception could not be removed."); }
    finally { setBusy(false); }
  }
  const describe = (entry: Entry) => entry.closed ? "Closed" : `${entry.opening?.slice(0, 5)}–${entry.closing?.slice(0, 5)}${entry.closing && entry.opening && entry.closing < entry.opening ? " next day" : ""}`;
  return <details className="outlet-hours-editor"><summary>Manage operating hours</summary>
    <p>Times use {hours?.timezone ?? "the outlet time zone"}. A closed date ends an overnight opening at midnight.</p>
    {error && <p role="alert" className="auth-error">{error} {!hours && <button type="button" onClick={() => void refresh().then(() => setError(""), () => setError("Hours could not be loaded. Please retry."))}>Retry</button>}</p>}
    {message && <p role="status" className="business-success">{message}</p>}
    {hours && <><dl>{days.map((name, index) => { const entry = hours.weekly.find(item => item.day === index); return <div key={name}><dt>{name}</dt><dd>{entry ? describe(entry) : "Not configured"}</dd></div>; })}</dl>
      <form className="owner-outlet-form" onSubmit={event => void submit(event, "weekly")}>
        <h3>Set weekly hours</h3><label>Day<select value={day} onChange={event => setDay(Number(event.target.value))}>{days.map((name, index) => <option value={index} key={name}>{name}</option>)}</select></label>
        <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> Closed</label>
        {!closed && <div className="owner-outlet-grid"><label>Opens<input type="time" required value={opening} onChange={event => setOpening(event.target.value)} /></label><label>Closes<input type="time" required value={closing} onChange={event => setClosing(event.target.value)} /></label></div>}
        <button className="business-secondary" disabled={busy}>Save weekly hours</button>
      </form>
      <form className="owner-outlet-form" onSubmit={event => void submit(event, "exception")}><h3>Set a date exception</h3>
        <label>Date<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
        <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> Closed on this date</label>
        {!closed && <div className="owner-outlet-grid"><label>Opens<input type="time" required value={opening} onChange={event => setOpening(event.target.value)} /></label><label>Closes<input type="time" required value={closing} onChange={event => setClosing(event.target.value)} /></label></div>}
        <label>Reason <span>Optional</span><input maxLength={200} value={reason} onChange={event => setReason(event.target.value)} /></label><button className="business-secondary" disabled={busy}>Save exception</button>
      </form>
      {hours.exceptions.length > 0 && <><h3>Date exceptions</h3><ul>{hours.exceptions.map(entry => <li key={entry.date}>{entry.date} · {describe(entry)} {entry.reason && `· ${entry.reason}`} <button type="button" disabled={busy} onClick={() => void remove(entry.date)}>Remove</button></li>)}</ul></>}
    </>}
  </details>;
}
