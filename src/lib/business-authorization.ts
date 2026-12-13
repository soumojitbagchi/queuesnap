// Inputs to this policy must come from the server's session and database, never
// directly from a request body or other client-supplied authorization claims.
export type BusinessActor =
  | { kind: "unauthenticated" | "unverified" }
  | { kind: "verified"; userId: string };

export type BusinessAuthorizationRecord = {
  ownerId: string;
  status: string;
  verificationStatuses: (string | null)[];
};

export function canManageBusiness(actor: BusinessActor, business: BusinessAuthorizationRecord | null): boolean {
  return actor.kind === "verified"
    && business !== null
    && business.ownerId === actor.userId
    && business.status === "ACTIVE"
    && business.verificationStatuses.length === 1
    && business.verificationStatuses[0] === "APPROVED";
}
