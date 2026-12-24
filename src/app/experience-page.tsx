import Link from "next/link";
import { ExperienceSwitch } from "./experience";
import { CustomerChoice } from "./customer-choice";
import { BusinessChoice } from "./business-choice";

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
          <span className="destination-label">XFlow for {experience}</span>
          <h1>{isBusiness ? <>Better queues.<br />Better days.</> : <>Your time is<br />yours again.</>}</h1>
          <p className="destination-copy">
            {isBusiness
              ? "Register your business and follow its verification status with your XFlow account."
              : "Join a queue and know where you stand, without spending your day in a waiting room."}
          </p>
          {isBusiness ? <BusinessChoice /> : <CustomerChoice />}
          <div className="availability-note">
            <span className="availability-icon" aria-hidden="true">✳</span>
            <div>
              <strong>{isBusiness ? "About business review" : "Find your next visit"}</strong>
              <p>{isBusiness ? "Business and outlet registrations are submitted for review. You can add outlets while your business is under review; reviewers will respond to submitted details." : "Find an outlet, check if its queue is accepting customers, and join as a guest or signed-in customer."}</p>
            </div>
          </div>
          <Link className="back-link" href="/?choose=1"><span aria-hidden="true">←</span> Back to experiences</Link>
        </div>
        <aside className="experience-guide" aria-label={isBusiness ? "Getting started with XFlow for business" : "How XFlow works"}>
          <div className="experience-guide-header"><span className="experience-guide-mark" aria-hidden="true">✳</span><span>{isBusiness ? "For your business" : "For your next visit"}</span></div>
          <h2>{isBusiness ? "A little more room to focus." : "A simpler way to wait."}</h2>
          <p>{isBusiness ? "Set up your outlet and keep your queue moving from one place." : "Discover local services and see what’s happening before you visit."}</p>
          <ol className="experience-guide-steps">
            {(isBusiness ? [
              ["Set up your business", "Add your details and submit them for review."],
              ["Prepare your outlet", "Add a location and the services you offer."],
              ["Manage your queue", "Open your queue when you’re ready to welcome customers."],
            ] : [
              ["Find a place", "Search for a service or explore the map."],
              ["Join the queue", "Choose a service and add your details."],
              ["Follow your visit", "Keep your ticket handy in this browser."],
            ]).map(([title, description], index) => <li key={title}><span aria-hidden="true">{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}
          </ol>
        </aside>
      </main>
      <footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer>
    </div>
  );
}
