import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { Agent, fetch as undiciFetch } from "undici";

import * as schema from "./schema";

const databaseUrl = process.env.Database_Url;
if (!databaseUrl) throw new Error("Database_Url is required");

// Opt in only on networks where IPv6 is unavailable or unreliable.
// Scope the dispatcher to Neon queries; do not change networking for the app.
const fetchOptions = process.env.NEON_IPV4_ONLY === "true"
  ? { dispatcher: new Agent({ connect: { family: 4 } }) }
  : undefined;
if (fetchOptions) {
  // The dispatcher and fetch must come from the same Undici version.
  neonConfig.fetchFunction = undiciFetch as unknown as typeof fetch;
}

export const db = drizzle(neon(databaseUrl, { fetchOptions }), { schema });
