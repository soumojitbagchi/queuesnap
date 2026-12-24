import Link from "next/link";
import { Suspense } from "react";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { OutletQrManager } from "./qr-manager";
type Params = Promise<{ id: string; outletId: string }>;
async function Content({ params }: { params: Params }) { const { id, outletId } = await params; return <OutletQrManager businessId={id} outletId={outletId} />; }
export default function OutletQrPage({ params }: { params: Params }) { return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1">xflow<span>.</span></Link></header><main className="owner-dashboard"><Suspense fallback={<LoadingSkeleton variant="dashboard" label="Loading QR code…" />}><Content params={params} /></Suspense></main></div>; }
