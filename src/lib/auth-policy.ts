export type AuthRole = "administrator" | "casier" | "membru";

export function environmentsForRole(role: AuthRole): Array<"DEMO" | "REAL"> {
  return role === "membru" ? ["REAL"] : ["DEMO", "REAL"];
}

export function canAccessEnvironment(role: AuthRole, environment: "DEMO" | "REAL") {
  return role !== "membru" || environment === "REAL";
}

export function canAddAdministrator(activeCount: number) {
  return activeCount < 2;
}

export function canRemoveAdministrator(activeCount: number) {
  return activeCount > 1;
}

export function isInvitationUsable(invitation: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }, now: Date) {
  return invitation.acceptedAt === null && invitation.revokedAt === null && invitation.expiresAt > now;
}
