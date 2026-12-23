import Link from "next/link";
import { ExperienceSwitch } from "../../experience";
import { OutletList } from "./outlet-list";
import { QrScanner } from "./qr-scanner";

export default function GuestPage() {
  return <div className="site-shell discovery-shell">
    <header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="customer" /></header>
    <main className="discovery-main">
      <section className="discovery-section" aria-labelledby="outlets-heading"><div className="discovery-heading"><div><p>Discover places around you</p><h1 id="outlets-heading">Find your next visit</h1></div><span>Browse without an account</span></div><QrScanner /><p><Link href="/customer/tickets">Your tickets</Link></p><OutletList /></section>
      <div className="discovery-coming"><div><strong>More ways to find your place</strong><p>Open an outlet to check its queue and services.</p></div><Link href="/customer">Customer options</Link></div>
    </main>
    <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
  </div>;
}
