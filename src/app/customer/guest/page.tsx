import Link from "next/link";
import { ExperienceSwitch } from "../../experience";
import { OutletList } from "./outlet-list";
import { QrScanner } from "./qr-scanner";

export default function GuestPage() {
  return <div className="site-shell discovery-shell">
    <header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="customer" /></header>
    <main className="discovery-main">
      <section className="discovery-section" aria-labelledby="outlets-heading">
        <div className="discovery-heading"><div><p>Find a little more time</p><h1 id="outlets-heading">Where to today?</h1><p className="discovery-subtitle">Find nearby services and see which queues are open.</p></div><div className="discovery-quick-actions"><Link href="/customer/tickets">Your tickets</Link><QrScanner /></div></div>
        <OutletList />
      </section>
    </main>
    <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
  </div>;
}
