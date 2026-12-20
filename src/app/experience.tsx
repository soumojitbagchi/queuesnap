"use client";

import { LoadingSkeleton } from "@/app/loading-skeleton";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

type Experience = "business" | "customer";
const preferenceKey = "xflow-experience";

function remember(experience: Experience) {
  try {
    localStorage.setItem(preferenceKey, experience);
  } catch {
    // Navigation remains available when browser storage is blocked.
  }
}

function Arrow() {
  return <span className="arrow" aria-hidden="true">↗</span>;
}

function ChoiceIcon({ type }: { type: Experience }) {
  return type === "business" ? (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M5 13h22l-2-7H7l-2 7Zm2 0v13h18V13M12 26v-7h8v7M5 13c0 2 1.4 3.5 3.4 3.5S12 15 12 13c0 2 1.8 3.5 4 3.5s4-1.5 4-3.5c0 2 1.6 3.5 3.6 3.5S27 15 27 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="10.5" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7.5 26v-2a8.5 8.5 0 0 1 17 0v2M23 9h4M25 7v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ChoiceCards() {
  return (
    <div className="choices">
      <Link className="choice" href="/business" onClick={() => remember("business")}>
        <span className="choice-top"><span className="choice-icon"><ChoiceIcon type="business" /></span><Arrow /></span>
        <span className="choice-title">I run a business</span>
        <span className="choice-copy">Register your business and check its review status.</span>
        <span className="choice-action">Explore for business <span aria-hidden="true">→</span></span>
      </Link>
      <Link className="choice" href="/customer" onClick={() => remember("customer")}>
        <span className="choice-top"><span className="choice-icon customer-icon"><ChoiceIcon type="customer" /></span><Arrow /></span>
        <span className="choice-title">I&apos;m a customer</span>
        <span className="choice-copy">Join a queue and spend less time waiting.</span>
        <span className="choice-action">Explore as a customer <span aria-hidden="true">→</span></span>
      </Link>
    </div>
  );
}

const subscribe = () => () => {};
const serverSnapshot = () => "loading";

function preferenceSnapshot() {
  if (new URLSearchParams(window.location.search).get("choose") === "1") return "choose";
  try {
    const saved = localStorage.getItem(preferenceKey);
    return saved === "business" || saved === "customer" ? saved : "choose";
  } catch {
    return "choose";
  }
}

export function ExperienceChooser() {
  const router = useRouter();
  const preference = useSyncExternalStore(subscribe, preferenceSnapshot, serverSnapshot);

  useEffect(() => {
    if (preference === "business" || preference === "customer") {
      router.replace(`/${preference}`);
    }
  }, [preference, router]);

  return (
    <>
      {preference === "choose" ? <ChoiceCards /> : <div className="choice-loading"><LoadingSkeleton variant="compact" label="Finding your experience…" /></div>}
      <noscript><style>{".choice-loading { display: none; }"}</style><ChoiceCards /></noscript>
    </>
  );
}

export function ExperienceSwitch({ current }: { current: Experience }) {
  const other = current === "business" ? "customer" : "business";
  return (
    <nav className="experience-nav" aria-label="Experience navigation">
      <Link href={`/${other}`} onClick={() => remember(other)}>
        Switch to {other === "business" ? "business" : "customer"} <span aria-hidden="true">↗</span>
      </Link>
      <Link href="/?choose=1">Choose experience</Link>
    </nav>
  );
}
