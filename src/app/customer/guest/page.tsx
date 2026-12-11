import Link from "next/link";
import { ExperienceSwitch } from "../../experience";

export default function GuestPage() {
  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link>
        <ExperienceSwitch current="customer" />
      </header>
      <main className="guest-main">
        <div className="guest-content">
          <span className="guest-icon" aria-hidden="true">✳</span>
          <p className="guest-label">XFlow for customers</p>
          <h1>Good to go, no account needed.</h1>
          <p className="guest-description">When guest joining is available, you&apos;ll be able to scan an outlet&apos;s QR code to join its queue without signing in.</p>
          <div className="availability-note guest-notice">
            <span className="availability-icon" aria-hidden="true">ⓘ</span>
            <div>
              <strong>Queue joining is coming soon</strong>
              <p>Guest queue joining isn&apos;t connected yet. There&apos;s nothing you need to do right now.</p>
            </div>
          </div>
          <nav className="guest-actions" aria-label="Customer navigation">
            <Link className="guest-back" href="/customer">Back to customer options</Link>
            <div><Link href="/customer/sign-in">Sign in</Link><Link href="/customer/sign-up">Create an account</Link></div>
          </nav>
        </div>
      </main>
      <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
    </div>
  );
}
