import Link from "next/link";
import { ExperienceSwitch } from "../../experience";
import { OutletList } from "./outlet-list";

export default function GuestPage() {
  return <div className="site-shell discovery-shell">
    <header className="site-header"><Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link><ExperienceSwitch current="customer" /></header>
    <main className="discovery-main">
      <div className="discovery-hero">
        <div className="discovery-hero-copy"><p className="discovery-kicker">Your time, back in your hands</p><h1>Find your place<br />in the day.</h1><p>Discover XFlow outlets around you and spend less time waiting.</p><a className="discovery-hero-link" href="#outlets-heading">Explore outlets <span aria-hidden="true">↓</span></a></div>
        <div className="discovery-illustration" aria-hidden="true"><div className="discovery-orbit orbit-a"/><div className="discovery-orbit orbit-b"/><div className="discovery-pin"><svg viewBox="0 0 32 40" fill="none"><path d="M16 38S2 25.5 2 15.4C2 7.5 8.3 1 16 1s14 6.5 14 14.4C30 25.5 16 38 16 38Z" fill="currentColor"/><circle cx="16" cy="15" r="5" fill="#E9F4EF"/></svg></div><span className="discovery-orbit-label">A little closer<br/>to your turn.</span></div>
      </div>
      <section className="discovery-section" aria-labelledby="outlets-heading"><div className="discovery-heading"><div><p>Explore at your own pace</p><h2 id="outlets-heading">Places to visit</h2></div><span>Browse without an account</span></div><OutletList /></section>
      <div className="discovery-coming"><div><strong>More ways to find your place</strong><p>QR scanning and queue joining are on their way.</p></div><Link href="/customer">Customer options</Link></div>
    </main>
    <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
  </div>;
}
