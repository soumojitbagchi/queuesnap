import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sampleOutlets, sampleOutletsEnabled } from "@/lib/sample-outlets";

type Suggestion = { kind: "service" | "area"; label: string };
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length < 3 || query.length > 100 || /\p{Cc}/u.test(query)) return Response.json({ suggestions: [] }, { headers });
  try {
    const result = await db.execute<Suggestion>(sql`
      WITH eligible AS (
        SELECT l.id, l.city FROM business_locations l JOIN businesses b ON b.id = l.business_id
        WHERE l.status = 'ACTIVE' AND b.status = 'ACTIVE'
          AND b.id <> 'c9955960-6a07-403b-b630-5cafb75cd7e1'::uuid
          AND (SELECT count(*) FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS') = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.business_id = b.id AND v.type = 'BUSINESS' AND v.status = 'APPROVED')
          AND (SELECT count(*) FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET') = 1
          AND EXISTS (SELECT 1 FROM verifications v WHERE v.location_id = l.id AND v.type = 'OUTLET' AND v.status = 'APPROVED')
      )
      SELECT kind, label FROM (
        (SELECT 'service'::text AS kind, min(s.name) AS label FROM services s JOIN eligible e ON e.id = s.location_id
          WHERE s.is_active AND position(lower(${query}) in lower(s.name)) > 0 GROUP BY lower(s.name) ORDER BY lower(s.name) LIMIT 5)
        UNION ALL
        (SELECT 'area'::text AS kind, min(e.city) AS label FROM eligible e
          WHERE position(lower(${query}) in lower(e.city)) > 0 GROUP BY lower(e.city) ORDER BY lower(e.city) LIMIT 5)
      ) choices ORDER BY kind, lower(label), label LIMIT 10
    `);
    const fixtures: Suggestion[] = sampleOutletsEnabled() ? sampleOutlets.flatMap(outlet => [{ kind: "area" as const, label: outlet.city }, ...outlet.services.map(service => ({ kind: "service" as const, label: service.name }))]).filter(item => item.label.toLowerCase().includes(query.toLowerCase())) : [];
    const seen = new Set<string>();
    const suggestions = [...result.rows, ...fixtures].filter(item => {
      if ((item.kind !== "service" && item.kind !== "area") || typeof item.label !== "string") return false;
      const key = `${item.kind}:${item.label.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a, b) => a.kind.localeCompare(b.kind) || a.label.localeCompare(b.label)).slice(0, 10);
    return Response.json({ suggestions }, { headers });
  } catch { return Response.json({ error: "Suggestions are temporarily unavailable." }, { status: 503, headers }); }
}
