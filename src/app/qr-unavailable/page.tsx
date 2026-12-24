import Link from "next/link";
export default function QrUnavailable() { return <main className="owner-dashboard"><section className="owner-state"><h1>QR code unavailable</h1><p>This code may have expired, been cancelled, or be outside the outlet’s working hours. Ask the outlet for a new code.</p><Link className="business-primary" href="/customer/guest">Find outlets</Link></section></main>; }
