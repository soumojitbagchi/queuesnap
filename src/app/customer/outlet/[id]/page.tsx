import Link from "next/link";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { Suspense } from "react";
import { ExperienceSwitch } from "../../../experience";
import { OutletDetails } from "./outlet-details";

async function OutletContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OutletDetails id={id} />;
}

export default function OutletPage({ params }: { params: Promise<{ id: string }> }) {
  return <div className="site-shell discovery-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="customer" /></header><main className="outlet-detail-main"><Link href="/customer/guest" className="outlet-back">← All outlets</Link><Suspense fallback={<LoadingSkeleton variant="details" label="Loading outlet details…" />}><OutletContent params={params} /></Suspense></main><footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer></div>;
}
