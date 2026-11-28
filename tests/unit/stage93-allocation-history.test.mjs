import { expect, it } from "vitest";
import { allocationPayments, availableTranches, planAllocation } from "../../src/lib/reconciliation/allocation-history";
import { estimatePenalty, obligationBalance } from "../../src/lib/finances/calculations";

const day = (value) => new Date(`2026-01-${String(value).padStart(2, "0")}T00:00:00Z`);
const allocation = (id, amountMinor, effectiveAt, releases = []) => ({
  id, amountMinor, effectiveAt: day(effectiveAt),
  releases: releases.map(([amountMinor, effectiveAt]) => ({ amountMinor, effectiveAt: day(effectiveAt) })),
});

it("păstrează principalul și penalitatea istorică după o realocare integrală", () => {
  const original = allocation("original", 10000n, 4, [[10000n, 10]]);
  const tranche = availableTranches(10000n, day(4), [original], [], day(10));
  expect(tranche).toEqual([{ amountMinor: 10000n, effectiveAt: day(10) }]);
  const originalPayments = allocationPayments([original], day(15));
  expect(obligationBalance(10000n, allocationPayments([original], day(9))).remaining).toBe(0n);
  expect(obligationBalance(10000n, originalPayments).remaining).toBe(10000n);
  expect(estimatePenalty(10000n, day(2), 10, originalPayments, day(15))).toBe(70n);
});

it("separă disponibilul inițial de sumele eliberate parțial și succesiv", () => {
  const original = allocation("original", 8000n, 4, [[3000n, 10]]);
  const second = allocation("second", 3000n, 10, [[1000n, 12]]);
  const before = availableTranches(10000n, day(4), [original, second], [], day(11));
  expect(before).toEqual([{ amountMinor: 2000n, effectiveAt: day(4) }]);
  const after = availableTranches(10000n, day(4), [original, second], [], day(12));
  expect(after).toEqual([
    { amountMinor: 2000n, effectiveAt: day(4) },
    { amountMinor: 1000n, effectiveAt: day(12) },
  ]);
  expect(planAllocation(after, 2500n)).toEqual([
    { amountMinor: 2000n, effectiveAt: day(4) },
    { amountMinor: 500n, effectiveAt: day(12) },
  ]);
  expect(planAllocation(after, 3001n)).toBeNull();
});

it("nu include avansul folosit ulterior înaintea datei aplicării", () => {
  const applied = allocation("advance", 6000n, 20);
  expect(allocationPayments([applied], day(19))).toEqual([]);
  expect(allocationPayments([applied], day(20))).toEqual([{ bookedAt: day(20), amountMinor: 6000n }]);
});

it("nu permite reutilizarea unui disponibil consumat de o returnare ulterioară", () => {
  const original = allocation("original", 8000n, 4, [[3000n, 10]]);
  expect(availableTranches(10000n, day(4), [original], [{ amountMinor: 4000n, effectiveAt: day(11) }], day(12)))
    .toEqual([{ amountMinor: 1000n, effectiveAt: day(10) }]);
});

it("datează returul după debit și după ultima corecție necesară", async () => {
  const { planReturn } = await import("../../src/lib/reconciliation/allocation-history");
  const original = allocation("original", 8000n, 4, [[3000n, 10], [2000n, 12]]);
  const tranches = availableTranches(10000n, day(4), [original], [], day(15));
  expect(planReturn(tranches, 2000n, day(8))).toEqual({ amountMinor: 2000n, effectiveAt: day(8) });
  expect(planReturn(tranches, 4000n, day(8))).toEqual({ amountMinor: 4000n, effectiveAt: day(10) });
  expect(planReturn(tranches, 6000n, day(8))).toEqual({ amountMinor: 6000n, effectiveAt: day(12) });
  const first = planReturn(tranches, 4000n, day(8));
  const remaining = availableTranches(10000n, day(4), [original], [first], day(15));
  expect(planReturn(remaining, 3000n, day(11))).toEqual({ amountMinor: 3000n, effectiveAt: day(12) });
  expect(planReturn(remaining, 3001n, day(11))).toBeNull();
  expect(obligationBalance(10000n, allocationPayments([original], day(9))).paid).toBe(8000n);
});

it("prioritizează luna explicită și distribuie o plată pentru două luni și jumătate", async () => {
  const { distributePayment } = await import("../../src/lib/reconciliation/allocation-history");
  const obligations = [
    { id: "ian", periodStart: day(1), capacity: 10000n },
    { id: "feb", periodStart: new Date("2026-02-01"), capacity: 10000n },
    { id: "mar", periodStart: new Date("2026-03-01"), capacity: 10000n },
  ];
  expect(distributePayment(25000n, obligations, "2026-02", false)).toEqual([
    { id: "feb", amountMinor: 10000n }, { id: "ian", amountMinor: 10000n }, { id: "mar", amountMinor: 5000n },
  ]);
  expect(distributePayment(25000n, obligations, "2026-02", true)).toEqual([
    { id: "feb", amountMinor: 10000n }, { id: "mar", amountMinor: 10000n }, { id: "ian", amountMinor: 5000n },
  ]);
});
