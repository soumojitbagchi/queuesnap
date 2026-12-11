import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import * as schema from "./schema";

const databaseUrl = process.env.Database_Url;
if (!databaseUrl) throw new Error("Database_Url is required");

export const db = drizzle(neon(databaseUrl), { schema });
