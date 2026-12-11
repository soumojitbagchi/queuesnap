import Link from "next/link";
import { ExperienceSwitch } from "./experience";

type Experience = "business" | "customer";

export function ExperiencePage({ experience }: { experience: Experience }) {
  const isBusiness = experience === "business";

  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">xflow<span>.</span></Link>
        <ExperienceSwitch current={experience} />
      </header>
      <main className="destination-main">
        <div className="destination-content">
          <span className="destination-label"><span className="status-dot" /> XFlow for {experience}</span>
          <h1>{isBusiness ? <>Better queues.<br />Better days.</> : <>Your time is<br />yours again.</>}</h1>
          <p className="destination-copy">
            {isBusiness
              ? "A calmer way to manage your outlets, customers and queues, all in one place."
              : "Join a queue and know where you stand, without spending your day in a waiting room."}
          </p>
          {!isBusiness && (
            <div className="customer-choice">
              <p>An account is optional. Choose what works for you.</p>
              <div className="customer-auth-links">
                <Link href="/customer/guest">Continue as guest</Link>
                <Link href="/customer/sign-in">Sign in</Link>
                <Link href="/customer/sign-up">Create an account</Link>
              </div>
            </div>
          )}
          <div className="availability-note">
            <span className="availability-icon" aria-hidden="true">✳</span>
            <div>
              <strong>{isBusiness ? "Business experience is on its way" : "Customer experience is on its way"}</strong>
              <p>{isBusiness ? "Sign-in and business verification aren’t connected yet." : "Queue joining isn’t connected yet. When it is, you’ll be able to join from an outlet’s QR code."}</p>
            </div>
          </div>
          <Link className="back-link" href="/?choose=1"><span aria-hidden="true">←</span> Back to experiences</Link>
        </div>
        <div className="destination-art" aria-hidden="true">
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="art-center"><span className="art-spark">✳</span><span>More time<br />for what matters.</span></div>
          <span className="art-dot dot-one" /><span className="art-dot dot-two" /><span className="art-dot dot-three" />
        </div>
      </main>
      <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
    </div>
  );
}
