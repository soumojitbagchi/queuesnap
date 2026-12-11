import Link from "next/link";

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const isSignUp = mode === "sign-up";

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-intro">
        <span className="auth-mark" aria-hidden="true">✳</span>
        <p className="auth-overline">XFlow for customers</p>
        <h1 id="auth-title">{isSignUp ? "A little more time for you." : "Welcome back."}</h1>
        <p>{isSignUp ? "Create an account for an easier way to wait." : "Sign in to pick up where you left off."}</p>
      </div>

      <div className="auth-notice" role="note" id="auth-notice">
        <span aria-hidden="true">ⓘ</span>
        <p><strong>Coming soon.</strong> Sign-in and account creation aren&apos;t connected yet.</p>
      </div>

      <div className="auth-fields" role="group" aria-label={isSignUp ? "Create account details" : "Sign in details"} aria-describedby="auth-notice">
        {isSignUp && (
          <div className="auth-field">
            <label htmlFor="name">Full name</label>
            <input id="name" type="text" autoComplete="name" placeholder="Your name" />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="email" placeholder="you@example.com" />
        </div>
        {isSignUp && (
          <div className="auth-field">
            <label htmlFor="phone">Phone number <span>Optional</span></label>
            <input id="phone" type="tel" autoComplete="tel" placeholder="Your phone number" />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete={isSignUp ? "new-password" : "current-password"} placeholder={isSignUp ? "Create a password" : "Enter your password"} />
        </div>
        <button className="auth-primary" type="button" disabled aria-describedby="auth-notice">
          {isSignUp ? "Create account" : "Sign in"}
        </button>
      </div>

      <div className="auth-divider"><span />or<span /></div>
      <button className="auth-google" type="button" disabled aria-describedby="auth-notice">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.19 3.32v2.77h3.55c2.08-1.91 3.28-4.73 3.28-8.1Z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.55-2.77c-.98.66-2.23 1.06-3.73 1.06-2.87 0-5.3-1.94-6.17-4.54H2.18v2.84A11 11 0 0 0 12 23Z" />
          <path fill="#FBBC05" d="M5.83 14.1A6.61 6.61 0 0 1 5.48 12c0-.73.13-1.44.35-2.1V7.06H2.18a11 11 0 0 0 0 9.88l3.65-2.84Z" />
          <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.58 10.58 0 0 0 12 1a11 11 0 0 0-9.82 6.06L5.83 9.9C6.7 7.3 9.13 5.36 12 5.36Z" />
        </svg>
        Continue with Google
      </button>
      <p className="auth-guest"><Link href="/customer/guest">Continue as guest <span aria-hidden="true">→</span></Link><span>No account needed</span></p>
      <p className="auth-alternate">
        {isSignUp ? "Already have an account?" : "New to XFlow?"}{" "}
        <Link href={isSignUp ? "/customer/sign-in" : "/customer/sign-up"}>{isSignUp ? "Sign in" : "Create an account"}</Link>
      </p>
    </section>
  );
}
