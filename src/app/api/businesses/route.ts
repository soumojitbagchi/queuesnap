import { authOrigins } from "@/lib/auth";
import { hasTrustedOrigin, readBusinessName } from "@/lib/business-request";
import { createOwnedBusiness, getVerifiedBusinessUser, listOwnedBusinesses } from "@/lib/businesses-server";

const responseHeaders = { "Cache-Control": "no-store" };
const error = (status: number) => Response.json(
  { error: "Request could not be completed" },
  { status, headers: responseHeaders },
);

export async function GET(request: Request) {
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    return Response.json({ businesses: await listOwnedBusinesses(user.userId) }, { headers: responseHeaders });
  } catch {
    return error(500);
  }
}

export async function POST(request: Request) {
  if (!authOrigins.some((origin) => hasTrustedOrigin(request, origin))) return error(403);
  try {
    const user = await getVerifiedBusinessUser(request.headers);
    if (user.kind !== "verified") return error(user.kind === "unauthenticated" ? 401 : 403);
    const name = await readBusinessName(request);
    if (!name) return error(400);
    const business = await createOwnedBusiness(user.userId, name);
    if (!business) return error(403);
    return Response.json({ business }, { status: 201, headers: responseHeaders });
  } catch {
    return error(500);
  }
}
