export const authRoles = ["administrator", "casier", "cenzor", "membru"] as const;
export type AuthRole = (typeof authRoles)[number];
export const environments = ["DEMO", "REAL"] as const;
export type Environment = (typeof environments)[number];

export function isAuthRole(role: string): role is AuthRole {
  return authRoles.some(value => value === role);
}

export function explicitEnvironments(role: string, input: unknown): Environment[] | null {
  if (!isAuthRole(role) || !Array.isArray(input) || !input.length || (role === "membru" && input.length !== 1)) return null;
  const selected = environments.filter(environment => input.includes(environment));
  return selected.length === input.length ? selected : null;
}

const permissions = {
  read: ["administrator", "casier", "cenzor"],
  operate: ["administrator", "casier"],
  export: ["administrator", "casier"],
  administer: ["administrator"],
  portal: ["membru"],
} satisfies Record<string, AuthRole[]>;

export function permits(roles: readonly string[], permission: keyof typeof permissions) {
  return permissions[permission].some(role => roles.includes(role));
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
