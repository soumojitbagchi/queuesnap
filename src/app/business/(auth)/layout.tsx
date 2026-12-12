import Link from "next/link";

export default function BusinessAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <Link className="wordmark" href="/?choose=1" aria-label="XFlow choose experience">
          xflow<span>.</span>
        </Link>
        <Link className="auth-back" href="/business"><span aria-hidden="true">←</span> Back to XFlow</Link>
      </header>
      <main className="auth-main">{children}</main>
      <footer className="auth-footer">Less waiting. More living.</footer>
    </div>
  );
}
