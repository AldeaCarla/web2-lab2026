import type { AppEnvironment } from "../authz";

const zero = BigInt(0);
const basis = BigInt(10_000);
const millisecondsPerDay = 86_400_000;

type Payment = { bookedAt: Date; amountMinor: bigint };

export function obligationBalance(amount: bigint, payments: { amountMinor: bigint }[]) {
  const paid = payments.reduce((sum, payment) => sum + payment.amountMinor, zero);
  const remaining = amount - paid;
  const status = remaining === zero ? "Achitată" : paid === zero ? "Neachitată" : "Achitată parțial";
  return { paid, remaining, status };
}

export function estimatePenalty(amount: bigint, dueAt: Date | null, dailyBasisPoints: number | null, payments: Payment[], asOf: Date) {
  if (!dueAt || dailyBasisPoints === null) return null;
  const dayOf = (date: Date) => Math.floor(date.getTime() / millisecondsPerDay);
  const cutoff = dayOf(asOf);
  let chargedThrough = dayOf(dueAt);
  let remaining = amount;
  let principalDays = zero;

  for (const payment of [...payments].sort((left, right) => left.bookedAt.getTime() - right.bookedAt.getTime())) {
    const day = dayOf(payment.bookedAt);
    if (day > cutoff) break;
    if (day > chargedThrough) {
      principalDays += remaining * BigInt(day - chargedThrough);
      chargedThrough = day;
    }
    remaining -= payment.amountMinor;
  }
  if (cutoff > chargedThrough) principalDays += remaining * BigInt(cutoff - chargedThrough);
  return (principalDays * BigInt(dailyBasisPoints) + basis / BigInt(2)) / basis;
}

const demoCategories = new Map([
  ["Plată furnizor apă rece", "Apă rece"],
  ["Plată furnizor apă caldă", "Apă caldă"],
  ["Plată furnizor gaz", "Gaz"],
  ["Plată furnizor încălzire", "Încălzire"],
  ["Plată servicii comune", "Servicii comune"],
  ["Comision bancar simulat", "Comisioane bancare"],
]);

export function expenseCategory(environment: AppEnvironment, description: string | null) {
  return (environment === "DEMO" ? demoCategories.get(description ?? "") : undefined) ?? "Necategorizate";
}
