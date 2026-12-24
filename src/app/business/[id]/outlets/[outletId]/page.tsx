import Link from "next/link";
import { Suspense } from "react";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { ExperienceSwitch } from "@/app/experience";
import { OutletOverview } from "./outlet-overview";

type Params = Promise<{ id: string; outletId: string }>;
async function OverviewContent({ params }: { params: Params }) {
  const { id, outletId } = await params;
  return <OutletOverview businessId={id} outletId={outletId} />;
}
export default function OutletPage({ params }: { params: Params }) {
  return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="business" /></header><main className="owner-dashboard"><Suspense fallback={<LoadingSkeleton variant="dashboard" label="Loading outlet overview…" />}><OverviewContent params={params} /></Suspense></main><footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer></div>;
}
