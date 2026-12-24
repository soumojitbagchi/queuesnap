import Link from "next/link";
import { ReviewDashboard } from "./review-dashboard";

export default function ReviewPage() {
  return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/">xflow<span>.</span></Link></header><main className="owner-dashboard"><Link className="owner-back" href="/business">← Your businesses</Link><ReviewDashboard /></main></div>;
}
