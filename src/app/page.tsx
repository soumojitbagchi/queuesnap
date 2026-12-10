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
          <div className="flow-mark" aria-hidden="true">
            <svg viewBox="0 0 124 36" fill="none">
              <path d="M2 18h25c12 0 12-14 24-14s12 28 24 28 12-14 24-14h23" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="2" cy="18" r="2" fill="currentColor" />
              <circle cx="122" cy="18" r="2" fill="currentColor" />
            </svg>
          </div>
          <p className="eyebrow">A little more time for life</p>
          <h1>What brings you here?</h1>
          <p className="intro-copy">Choose how you&apos;d like to experience XFlow.</p>
        </div>
        <ExperienceChooser />
        <p className="choice-note"><span aria-hidden="true">✳</span> You can always switch experiences later.</p>
      </main>

      <footer className="site-footer">
        <span>One platform. Two different experiences.</span>
        <span>Made for time well spent.</span>
      </footer>
    </div>
  );
}
