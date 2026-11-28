import { expect, it } from "vitest";
import { obligationBalance, estimatePenalty, expenseCategory } from "../../src/lib/finances/calculations";

const date = (day) => new Date(`2026-04-${String(day).padStart(2, "0")}`);
const payment = (day, amountMinor) => ({ bookedAt: date(day), amountMinor });

it("derivează stările și soldul principal", () => {
  expect(obligationBalance(10000n, [])).toEqual({ paid: 0n, remaining: 10000n, status: "Neachitată" });
  expect(obligationBalance(10000n, [payment(13, 4000n)])).toEqual({ paid: 4000n, remaining: 6000n, status: "Achitată parțial" });
  expect(obligationBalance(10000n, [payment(13, 4000n), payment(15, 6000n)])).toEqual({ paid: 10000n, remaining: 0n, status: "Achitată" });
});

it("calculează penalitatea după datele plăților, inclusiv în ziua plății", () => {
  const payments = [payment(15, 6000n), payment(13, 4000n)];
  expect(estimatePenalty(10000n, date(10), 10, payments, date(20))).toBe(42n);
  expect(estimatePenalty(10000n, date(10), 10, payments, date(12))).toBe(20n);
  expect(estimatePenalty(10000n, date(10), 10, [payment(10, 10000n)], date(20))).toBe(0n);
  expect(estimatePenalty(10000n, date(10), 10, [payment(9, 4000n)], date(11))).toBe(6n);
  expect(estimatePenalty(10000n, date(10), 10, [payment(11, 4000n), payment(11, 6000n)], date(20))).toBe(10n);
});

it("rotunjește doar totalul și distinge lipsa datelor de o valoare zero", () => {
  expect(estimatePenalty(400n, date(10), 10, [payment(11, 100n)], date(12))).toBe(1n);
  expect(estimatePenalty(10000n, null, 10, [], date(20))).toBeNull();
  expect(estimatePenalty(10000n, date(10), null, [], date(20))).toBeNull();
  expect(estimatePenalty(10000n, date(10), 0, [], date(20))).toBe(0n);
});

it("clasifică doar descrierile DEMO cunoscute", () => {
  expect(expenseCategory("DEMO", "Plată furnizor gaz")).toBe("Gaz");
  expect(expenseCategory("DEMO", "Comision bancar simulat")).toBe("Comisioane bancare");
  expect(expenseCategory("DEMO", "Transfer intern")).toBe("Necategorizate");
  expect(expenseCategory("REAL", "Plată furnizor gaz")).toBe("Necategorizate");
});
