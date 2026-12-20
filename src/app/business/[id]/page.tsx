import Link from "next/link";
import { LoadingSkeleton } from "@/app/loading-skeleton";
import { Suspense } from "react";
import { ExperienceSwitch } from "../../experience";
import { BusinessDashboard } from "./business-dashboard";

async function DashboardContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BusinessDashboard id={id} />;
}

export default function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="business" /></header><main className="owner-dashboard"><Link className="owner-back" href="/business">← Your businesses</Link><Suspense fallback={<LoadingSkeleton variant="dashboard" label="Loading your business…" />}><DashboardContent params={params} /></Suspense></main><footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer></div>;
}
