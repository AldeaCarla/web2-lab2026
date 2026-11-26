import { describe, expect, it } from "vitest";
import { canAccessEnvironment, canAddAdministrator, canRemoveAdministrator, environmentsForRole, isInvitationUsable } from "../../src/lib/auth-policy.ts";

describe("P25 access and account policy", () => {
  it("limits members to REAL and grants operational roles both environments", () => {
    expect(environmentsForRole("membru")).toEqual(["REAL"]);
    expect(canAccessEnvironment("membru", "DEMO")).toBe(false);
    expect(canAccessEnvironment("membru", "REAL")).toBe(true);
    expect(environmentsForRole("administrator")).toEqual(["DEMO", "REAL"]);
    expect(environmentsForRole("casier")).toEqual(["DEMO", "REAL"]);
  });

  it("enforces the two administrator cap and preserves one active administrator", () => {
    expect(canAddAdministrator(0)).toBe(true);
    expect(canAddAdministrator(1)).toBe(true);
    expect(canAddAdministrator(2)).toBe(false);
    expect(canRemoveAdministrator(1)).toBe(false);
    expect(canRemoveAdministrator(2)).toBe(true);
  });

  it("rejects expired, revoked, and accepted invitations", () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    expect(isInvitationUsable({ acceptedAt: null, revokedAt: null, expiresAt: new Date("2026-11-26T12:01:00.000Z") }, now)).toBe(true);
    expect(isInvitationUsable({ acceptedAt: null, revokedAt: null, expiresAt: now }, now)).toBe(false);
    expect(isInvitationUsable({ acceptedAt: now, revokedAt: null, expiresAt: new Date("2026-11-27T12:00:00.000Z") }, now)).toBe(false);
    expect(isInvitationUsable({ acceptedAt: null, revokedAt: now, expiresAt: new Date("2026-11-27T12:00:00.000Z") }, now)).toBe(false);
  });
});
