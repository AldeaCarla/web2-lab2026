import { expect, it } from "vitest";
import { visibleObligation, visiblePayment } from "../../src/lib/portal/interval";

const date = (day) => new Date(day + "T00:00:00Z");
const assignment = { validFrom: date("2026-01-15"), validTo: date("2026-04-01") };
it("ascunde lunile de tranziție și aplică limita exclusivă", () => {
  expect(visibleObligation(assignment, date("2026-01-01"), date("2026-01-31"))).toBe(false);
  expect(visibleObligation(assignment, date("2026-01-16"), date("2026-01-31"))).toBe(false);
  expect(visibleObligation(assignment, date("2026-03-01"), date("2026-03-31"))).toBe(true);
  expect(visibleObligation(assignment, date("2026-03-01"), date("2026-04-01"))).toBe(false);
  expect(visiblePayment(assignment, date("2026-01-15"))).toBe(true);
  expect(visiblePayment(assignment, date("2026-04-01"))).toBe(false);
});

it("limitează domeniile jurnalului și omite e-mailul istoric", async () => {
  const { auditScopes, auditDetails } = await import("../../src/lib/audit");
  expect(auditScopes(true, false)).toEqual(["DEMO"]);
  expect(auditScopes(false, true)).toEqual(["REAL", "GLOBAL", "HISTORICAL"]);
  expect(auditScopes(false, false)).toEqual([]);
  expect(auditDetails("invitation.created", { email: "address@example.test", roleCode: "membru" })).toEqual({ roleCode: "membru" });
});
