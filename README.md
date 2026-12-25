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
- `NEON_IPV4_ONLY`: optional; set to `true` if this machine has unreliable IPv6 connectivity to Neon. This affects database HTTP requests only. Restart the development server after changing it.
- `BETTER_AUTH_URL_main` and `BETTER_AUTH_URL_backup`: allowed application origins, for example `http://localhost:3000` and `http://localhost:3001` locally. Set at least one. Better Auth uses the request's configured origin, with the main origin as its default when set.
- `BETTER_AUTH_SECRET`: a long, random authentication secret.
- `google_clienet_id` and `google_clienet_secret`: Google OAuth credentials (the spelling matches the existing application configuration).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: SMTP server, port, implicit TLS (`true` or `false`), login, password, and sender address. Use implicit TLS on port 465 or STARTTLS on port 587; STARTTLS is required when `SMTP_SECURE=false`. Configure an actual SMTP provider and authorized sender before testing delivery.
- `VERIFICATION_REVIEWER_EMAILS`: comma-separated verified account email addresses authorized to review business and outlet submissions. Set this server-side in every deployment; an empty value denies reviewer access. Configure and revoke reviewers through deployment configuration, never through public registration.
- `AUTH_TRUSTED_IP_HEADER`: trusted proxy IP header name. Configure this for production only when the proxy strips untrusted inbound copies. Without a resolvable client IP, Better Auth shares a rate-limit bucket per endpoint, so one client can block other users; validate proxy behavior before deployment.

Verification requests are submitted from the owner's business dashboard. Authorized reviewers can visit `/review`; reviewers can approve, reject, or request more information. Evidence is stored in the database and downloads require an authenticated owner or reviewer. Files are limited to 2 MB each, and previous files are replaced on resubmission. Decision emails are best-effort; the dashboard remains the source of truth. Apply database migrations before enabling the workflow.

Before starting the app with a new database, confirm `Database_Url` points to the intended database and run `npx drizzle-kit migrate --config=drizzle.config.ts` from the project root. The initial migration creates the user and auth tables, including `auth_rate_limits`. If auth returns HTTP 500 because an auth table is missing, check that the migrations ran against the same database the app uses.

Staff profiles, queue and QR audit writes, and outlet activity require the staff-foundation migration and subsequent leader-role migrations. Check the target database's migration history and take an appropriate backup before applying migrations; do not edit an already-applied migration. Owners can currently add and rename staff and view recorded staff, queue, and QR actions. Invitations, schedule-driven availability, staff reassignment choices, and delegated queue controls are not yet available.

The PostgreSQL integration tests are opt-in because they create and remove test fixtures. Point `QUEUESNAP_TEST_PGHOST`, `QUEUESNAP_TEST_PGPORT`, and optionally `QUEUESNAP_TEST_PGDATABASE` at an isolated, disposable PostgreSQL database with all migrations applied before running `node --test tests/*-postgres.test.mjs`. Never point these tests at a production database.

If the account status cannot be checked, make sure `BETTER_AUTH_URL_main` or `BETTER_AUTH_URL_backup` matches the origin in your browser and `BETTER_AUTH_SECRET` is set, then restart the development server. The account links remain available, but sign-in will not work until authentication is configured. SMTP settings are also required to deliver verification emails; Google OAuth credentials alone do not provide SMTP access. If an account was created but no email arrived, sign in and use the verification page to request another link after configuring SMTP.

Email sign-up sends a one-hour verification link, and password sign-in requires a verified email. Users can request another verification link or use the password recovery pages. Password reset links expire after one hour and reset revokes existing sessions. SMTP delivery still requires an appropriately configured provider and real delivery verification. Business operations separately check authorization server-side.

Deployment checks, including trusted proxy behavior, secure cookies, HTTPS and actual email delivery, remain outstanding; see the security plan.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Local outlet discovery samples

Set `DISCOVERY_SAMPLE_OUTLETS=true` in `.env.local` and restart the development server to show clearly labelled fictional sample outlets in the discovery list. Samples are returned only in development mode; they are not approved businesses and cannot be used for directions or joining. Remove the setting or set it to `false` to hide them.

## Outlet map configuration

Set `NEXT_PUBLIC_MAP_STYLE_URL` to an approved MapLibre-compatible style URL for the selected tile provider. Without it, development uses MapLibre demo tiles for preview only (limited coverage and detail); production shows a map-unavailable message while preserving the outlet list. Map requests go directly to the configured map provider, which can observe the viewed area. Choose a provider and verify its attribution, usage limits, privacy terms, and production suitability before deployment.

## Place search

In development, explicit place searches use the public Photon demonstration service (`https://photon.komoot.io/api/`), which can throttle requests and has no availability guarantee. Search text is sent directly from the browser to that provider on submission. Production requires `NEXT_PUBLIC_GEOCODER_URL` to point to a suitable HTTPS Photon-compatible endpoint with browser CORS support; set it at build time and review the provider’s privacy, attribution, usage and service terms. Never put secret keys in a `NEXT_PUBLIC_` value. A selected geocoded place searches eligible outlets within a default 10 km radius; results are paginated.
