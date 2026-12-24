"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
type Outlet = { id: string; name: string; businessId: string; businessName: string };
export function StaffQrOutlets({ userId }: { userId: string }) {
  const [state, setState] = useState<{ userId: string; outlets: Outlet[] | null; error: boolean }>({ userId, outlets: null, error: false });
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/staff/outlets", { cache: "no-store", signal: controller.signal }).then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (!Array.isArray(data.outlets)) throw new Error(); setState({ userId, outlets: data.outlets, error: false }); }).catch(() => { if (!controller.signal.aborted) setState({ userId, outlets: null, error: true }); });
    return () => controller.abort();
  }, [userId]);
  if (state.userId !== userId || (!state.outlets && !state.error)) return <p role="status">Loading assigned outlets…</p>;
  if (state.error) return <p role="alert">Couldn’t load assigned outlets. Refresh to try again.</p>;
  if (!state.outlets?.length) return null;
  return <section className="business-panel"><h2>Assigned outlets</h2><p>Manage customer QR codes for your assigned outlets.</p><ul className="business-list">{state.outlets.map(outlet => <li key={outlet.id}><strong>{outlet.name}</strong><span>{outlet.businessName}</span><Link href={`/business/${encodeURIComponent(outlet.businessId)}/outlets/${encodeURIComponent(outlet.id)}/qr`}>Manage QR code →</Link></li>)}</ul></section>;
}
