import Link from "next/link";
import { ExperienceChooser } from "./experience";

export default function Home() {
  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="wordmark" href="/?choose=1" aria-label="XFlow home">xflow<span>.</span></Link>
        <span className="header-tagline">Less waiting. More living.</span>
      </header>

      <main className="home-main">
        <div className="intro">
          <p className="eyebrow">A little more time for life</p>
          <h1>Make time for<br />what matters.</h1>
          <p className="intro-copy">Find a place, join the queue and get on with your day. Or bring a little more flow to your business.</p>
        </div>
        <ExperienceChooser />
        <p className="choice-note">You can switch between customer and business any time.</p>
      </main>

      <footer className="site-footer">
        <span>One platform. Two different experiences.</span>
        <span>Made for time well spent.</span>
      </footer>
    </div>
  );
}
