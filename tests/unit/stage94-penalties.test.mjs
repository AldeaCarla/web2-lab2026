import { describe, expect, it } from "vitest";
import { calculatePenalty, civilDay } from "../../src/lib/finances/penalties";
import { distributePayment } from "../../src/lib/reconciliation/allocation-history";

const date = (day) => new Date(day + "T00:00:00Z");
const policy = { id: "p", startsOn: date("2026-03-01"), graceDays: 2, dailyBasisPoints: 100, capBasisPoints: 10000 };
const input = { amountMinor: 20000n, dueAt: date("2026-03-01"), policies: [policy], allocations: [], adjustments: [] };
const calc = (day, options = {}) => calculatePenalty({ ...input, ...options }, date(day));
const tranche = (amountMinor, effective, recorded = effective, releases = []) => ({
  amountMinor, effectiveAt: date(effective), createdAt: date(recorded), releases,
});

describe("penalități DEMO", () => {
  it("distinge zero de lipsa scadenței sau politicii și include data de referință", () => {
    expect(calc("2026-03-03").gross).toBe(0n);
    expect(calc("2026-03-04").gross).toBe(200n);
    expect(calc("2026-03-04", { dueAt: null }).gross).toBeNull();
    expect(calc("2026-02-28").gross).toBeNull();
  });
  it("convertește momentele la zile civile inclusiv la schimbarea orei", () => {
    expect(civilDay(new Date("2026-03-29T20:59:00Z"))).toBe("2026-03-29");
    expect(civilDay(new Date("2026-03-29T21:00:00Z"))).toBe("2026-03-30");
    expect(calc("2026-03-30", { dueAt: date("2026-03-27"), policies: [{ ...policy, graceDays: 0 }] }).gross).toBe(600n);
  });
  it("plafonează exact și rotunjește jumătatea de ban o singură dată", () => {
    const options = { amountMinor: 5n, policies: [{ ...policy, dailyBasisPoints: 1000, capBasisPoints: 3000 }] };
    expect(calc("2026-03-04", options).gross).toBe(1n);
    expect(calc("2026-03-20", options)).toMatchObject({ gross: 2n, numerator: 15000n });
  });
  it("reduce principalul după ziua plății parțiale", () => {
    expect(calc("2026-03-06", { allocations: [tranche(15000n, "2026-03-05")] }).gross).toBe(450n);
  });
  it("FIFO și ordinea recentă produc penalități diferite", () => {
    const obligations = [{ id: "old", periodStart: date("2026-01-01"), capacity: 20000n },
      { id: "new", periodStart: date("2026-02-01"), capacity: 18000n }];
    for (const [newest, expected] of [[false, 0n], [true, 30n]]) {
      const plan = distributePayment(35000n, obligations, undefined, newest);
      expect(calc("2026-03-04", { allocations: [tranche(plan.find((row) => row.id === "old").amountMinor, "2026-03-03")] }).gross).toBe(expected);
    }
  });
  it("aplică avansul și eliberarea din ziua următoare datei efective", () => {
    const releases = [{ amountMinor: 5000n, effectiveAt: date("2026-03-06") }];
    expect(calc("2026-03-07", { allocations: [tranche(10000n, "2026-03-04", "2026-03-04", releases)] }).gross).toBe(550n);
  });
  it("schimbă procentul prospectiv și păstrează grația și plafonul fixate", () => {
    const policies = [policy, { ...policy, id: "q", startsOn: date("2026-03-05"), capBasisPoints: 0, graceDays: 50, dailyBasisPoints: 200 }];
    expect(calc("2026-03-05", { policies })).toMatchObject({ gross: 600n, terms: { capBasisPoints: 10000, graceDays: 2 } });
  });
  it("protejează prefixul închis față de o alocare confirmată mai târziu", () => {
    const base = calc("2026-03-05");
    const adjustments = [{ day: date("2026-03-05"), recordedAt: date("2026-03-05"), rawNumerator: base.numerator, amountMinor: 200n, reversalId: null }];
    const options = { adjustments, assessment: base.terms, allocations: [tranche(10000n, "2026-03-01", "2026-03-06")] };
    expect(calc("2026-03-04", options).gross).toBe(200n);
    expect(calc("2026-03-06", options)).toMatchObject({ gross: 500n, waived: 200n, remaining: 300n });
    expect(calc("2026-03-06", { allocations: options.allocations }).gross).toBe(300n);
  });
  it("o corecție restaurează suma fără a reface plafonul", () => {
    const options = { policies: [{ ...policy, capBasisPoints: 200 }] };
    const base = calc("2026-03-05", options);
    const adjustments = [
      { day: date("2026-03-05"), recordedAt: date("2026-03-05"), rawNumerator: base.numerator, amountMinor: 200n, reversalId: null },
      { day: date("2026-03-06"), recordedAt: date("2026-03-06"), rawNumerator: base.numerator, amountMinor: 100n, reversalId: "a" },
    ];
    expect(calc("2026-03-09", { ...options, adjustments, assessment: base.terms })).toMatchObject({ gross: 400n, waived: 100n, remaining: 300n });
  });
});

it("recalculează o perioadă deschisă cu o alocare târzie la aceeași referință civilă", () => {
  const reference = "2026-03-05";
  expect(calc(reference).gross).toBe(400n);
  expect(calc(reference, { allocations: [tranche(10000n, "2026-03-01", "2026-03-06")] }).gross).toBe(200n);
});

it("evită o zi suplimentară la trecerea la ora de iarnă", () => {
  const options = { dueAt: date("2026-10-23"), policies: [{ ...policy, graceDays: 0 }] };
  expect(calc("2026-10-26", options).gross).toBe(600n);
});

it("la 0,02% pe zi ordinea unei plăți de 350 lei schimbă penalitatea", () => {
  const obligations = [
    { id: "oct", periodStart: date("2026-10-01"), capacity: 20000n },
    { id: "nov", periodStart: date("2026-11-01"), capacity: 18000n },
  ];
  const rate = { ...policy, startsOn: date("2026-12-01"), dailyBasisPoints: 2, graceDays: 0 };
  const outcomes = [false, true].map(newest => {
    const allocation = distributePayment(35000n, obligations, undefined, newest);
    return obligations.map(({ id, capacity }, index) => {
      const payment = allocation.find(row => row.id === id).amountMinor;
      const result = calculatePenalty({
        amountMinor: capacity, dueAt: date(index ? "2026-12-20" : "2026-12-01"),
        policies: [rate], allocations: [tranche(payment, "2026-12-01")], adjustments: [],
      }, date("2026-12-11"));
      return [capacity - payment, result.gross];
    });
  });
  expect(outcomes).toEqual([[[0n, 0n], [3000n, 0n]], [[3000n, 6n], [0n, 0n]]]);
});
