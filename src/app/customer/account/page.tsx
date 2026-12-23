import Link from "next/link";
import { CustomerAccount } from "./account";
export default function Page() { return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1">xflow<span>.</span></Link><Link href="/customer">Customer home</Link></header><main className="outlet-detail-main"><CustomerAccount /></main></div>; }
