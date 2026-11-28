import { expect, it } from "vitest";
import { dashboardMetrics, memberTotals } from "../../src/lib/dashboard-presentation";

const jan = new Date("2026-01-01");
const feb = new Date("2026-02-01");
const statements = [{
  periodStart: jan, periodEnd: new Date("2026-01-31"), openingBalanceMinor: 1000n, closingBalanceMinor: 1100n,
  transactions: [{ amountMinor: 300n }, { amountMinor: -200n }],
}];
const obligations = [
  { periodStart: jan, amountMinor: 100n, paid: 100n, remaining: 0n },
  { periodStart: jan, amountMinor: 100n, paid: 30n, remaining: 70n },
  { periodStart: feb, amountMinor: 120n, paid: 120n, remaining: 0n },
];

it("filtrează indicatorii, păstrând lunile pentru comparație", () => {
  const january = dashboardMetrics(statements, obligations, "2026-01");
  expect(january.bank).toMatchObject({ credits: 300n, debits: 200n, closing: 1100n, confirmed: true });
  expect(january.remaining).toBe(70n);
  expect(january.counts).toEqual([1, 1, 0]);
  const february = dashboardMetrics(statements, obligations, "2026-02");
  expect(february.bank).toBeNull();
  expect(february.remaining).toBe(0n);
  expect(february.series).toEqual(january.series);
  expect(february.months).toEqual(["2026-01", "2026-02"]);
  expect(dashboardMetrics(statements, obligations, "2026-03").invalid).toBe(true);
});

it("diferențiază un sold neconfirmat și calculează lunile integral achitate", () => {
  expect(dashboardMetrics([{ ...statements[0], closingBalanceMinor: 1101n }], [], "toate").bank.confirmed).toBe(false);
  expect(dashboardMetrics([], [], "toate")).toMatchObject({ bank: null, remaining: null, counts: [0, 0, 0] });
  expect(memberTotals(obligations)).toEqual({ paid: 250n, remaining: 70n, paidMonths: 1 });
});
