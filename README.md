This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Authentication and email configuration

Set these variables in your deployment environment or a local `.env.local` (never commit credentials):

- `Database_Url`: Neon database connection URL.
- `BETTER_AUTH_URL_main` and `BETTER_AUTH_URL_backup`: allowed application origins, for example `http://localhost:3000` and `http://localhost:3001` locally. Set at least one. Better Auth uses the request's configured origin, with the main origin as its default when set.
- `BETTER_AUTH_SECRET`: a long, random authentication secret.
- `google_clienet_id` and `google_clienet_secret`: Google OAuth credentials (the spelling matches the existing application configuration).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: SMTP server, port, implicit TLS (`true` or `false`), login, password, and sender address. Use implicit TLS on port 465 or STARTTLS on port 587; STARTTLS is required when `SMTP_SECURE=false`. Configure an actual SMTP provider and authorized sender before testing delivery.
- `AUTH_TRUSTED_IP_HEADER`: trusted proxy IP header name. Configure this for production only when the proxy strips untrusted inbound copies. Without a resolvable client IP, Better Auth shares a rate-limit bucket per endpoint, so one client can block other users; validate proxy behavior before deployment.

Before starting the app with a new database, confirm `Database_Url` points to the intended database and run `npx drizzle-kit migrate --config=drizzle.config.ts` from the project root. The initial migration creates the user and auth tables, including `auth_rate_limits`. If auth returns HTTP 500 because an auth table is missing, check that the migrations ran against the same database the app uses.

If the account status cannot be checked, make sure `BETTER_AUTH_URL_main` or `BETTER_AUTH_URL_backup` matches the origin in your browser and `BETTER_AUTH_SECRET` is set, then restart the development server. The account links remain available, but sign-in will not work until authentication is configured. SMTP settings are also required to deliver verification emails; Google OAuth credentials alone do not provide SMTP access. If an account was created but no email arrived, sign in and use the verification page to request another link after configuring SMTP.

Email sign-up sends a one-hour verification link. Users can request another on the customer or business verification page; delivery errors can be retried there. Existing password sign-in remains available before verification. Business registration must separately enforce verified email server-side. Google email verification uses the provider's `email_verified` claim.

This is not a public-signup release-readiness claim: the security plan calls for verified-email enforcement for password sign-in and a secure account recovery flow before public signup. Those controls remain outstanding.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
