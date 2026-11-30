import { describe, expect, it } from "vitest";
import { explicitEnvironments, permits, canAddAdministrator, canRemoveAdministrator, isInvitationUsable } from "../../src/lib/auth-policy.ts";

describe("P25 access and account policy", () => {
  it("requires explicit environments and limits members to one", () => {
    expect(explicitEnvironments("membru", ["DEMO"])).toEqual(["DEMO"]);
    expect(explicitEnvironments("membru", ["DEMO", "REAL"])).toBeNull();
    expect(explicitEnvironments("casier", [])).toBeNull();
    expect(explicitEnvironments("membru", Array(1))).toBeNull();
    expect(explicitEnvironments("cenzor", ["REAL", "REAL"])).toBeNull();
    expect(explicitEnvironments("cenzor", ["OTHER"])).toBeNull();
    expect(explicitEnvironments("cenzor", ["REAL"])).toEqual(["REAL"]);
  });

  it.each([
    ["administrator", [true, true, true, true, false]],
    ["casier", [true, true, true, false, false]],
    ["cenzor", [true, false, false, false, false]],
    ["membru", [false, false, false, false, true]],
    ["rol-necunoscut", [false, false, false, false, false]],
  ])("aplică matricea pentru %s", (role, expected) => {
    const actions = ["read", "operate", "export", "administer", "portal"];
    expect(actions.map(action => permits([role], action))).toEqual(expected);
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
