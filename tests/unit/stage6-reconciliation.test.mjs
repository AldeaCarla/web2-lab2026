import { expect, it } from "vitest";
import { findExactMatches, reconciliationStatus } from "../../src/lib/reconciliation/matching";

const date = (value) => new Date(value);
const obligation = { id: "o1", apartment: { label: "Bloc A · Ap. 1" }, periodStart: date("2026-01-01"), periodEnd: date("2026-01-31"), amountMinor: 43250n, reconciliations: [] };
const transaction = {
  id: "t1", bookedAt: date("2026-01-31"), description: "Încasare întreținere – ap. 01 / Locatar DEMO",
  amountMinor: 43250n, reconciliation: null,
  statement: { periodStart: date("2026-01-01"), periodEnd: date("2026-01-31"), bankAccount: { label: "Bloc A · Cont DEMO" } },
};

it("asociază exact o încasare din extrasul lunar Bloc A DEMO", () => {
  expect(findExactMatches("DEMO", [transaction], [obligation])).toEqual([{
    transactionId: "t1", obligationId: "o1", score: 100, explanation: expect.any(String),
  }]);
  expect(reconciliationStatus(43250n, null)).toBe("unreconciled");
  expect(reconciliationStatus(43250n, { id: "r1" })).toBe("reconciled");
  expect(reconciliationStatus(-1000n, null)).toBe("inapplicable");
});

it("păstrează pentru revizuire descrierile ambigue, sumele diferite și perioadele nesigure", () => {
  for (const row of [
    { ...transaction, description: "ap. 01" },
    { ...transaction, description: "Încasare întreținere – ap. 01 / Locatar ap. 02" },
    { ...transaction, description: "Încasare întreținere – ap. 01 / februarie" },
    { ...transaction, amountMinor: 43251n },
    { ...transaction, bookedAt: date("2026-02-01") },
    { ...transaction, statement: { ...transaction.statement, periodStart: date("2026-01-02") } },
    { ...transaction, statement: { ...transaction.statement, bankAccount: { label: "Alt cont" } } },
  ]) {
    expect(findExactMatches("DEMO", [row], [obligation])).toEqual([]);
  }
  expect(findExactMatches("REAL", [transaction], [obligation])).toEqual([]);
  expect(findExactMatches("DEMO", [transaction], [{ ...obligation, periodStart: date("2026-02-01") }])).toEqual([]);
});

it("cere unicitate la ambele capete și păstrează asocierile confirmate", () => {
  expect(findExactMatches("DEMO", [transaction, { ...transaction, id: "t2" }], [obligation])).toEqual([]);
  expect(findExactMatches("DEMO", [transaction], [obligation, { ...obligation, id: "o2" }])).toEqual([]);
  expect(findExactMatches("DEMO", [{ ...transaction, reconciliation: { id: "r1" } }], [obligation])).toEqual([]);
  expect(findExactMatches("DEMO", [transaction], [{ ...obligation, reconciliations: [{ id: "r1" }] }])).toEqual([]);
});
