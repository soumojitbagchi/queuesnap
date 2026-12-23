import Link from "next/link";
import { Suspense } from "react";
import { TicketView } from "./ticket-view";
async function Content({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <TicketView id={id} />; }
export default function Page({ params }: { params: Promise<{ id: string }> }) { return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1">xflow<span>.</span></Link></header><main className="outlet-detail-main"><Suspense fallback={<p role="status">Loading ticket…</p>}><Content params={params} /></Suspense></main></div>; }
