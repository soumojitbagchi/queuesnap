import Link from "next/link";
import { MyTickets } from "./my-tickets";
export default function Page() { return <div className="site-shell"><header className="site-header"><Link className="wordmark" href="/?choose=1">xflow<span>.</span></Link><Link href="/customer/guest">Find outlets</Link></header><main className="outlet-detail-main"><h1>Your tickets</h1><MyTickets /></main></div>; }
