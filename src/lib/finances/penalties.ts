const basis = BigInt(10000);
const zero = BigInt(0);
const dayLength = 86_400_000;

const bucharest = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bucharest", dateStyle: "short" });
export const civilDay = (instant: Date) => bucharest.format(instant);
const ordinal = (date: Date) => Math.floor(date.getTime() / dayLength);
const civilOrdinal = (instant: Date) => ordinal(new Date(civilDay(instant)));

type Policy = { id: string; startsOn: Date; dailyBasisPoints: number; capBasisPoints: number; graceDays: number };
type Tranche = { effectiveAt: Date; amountMinor: bigint };
type Allocation = Tranche & { createdAt: Date; releases: Tranche[] };
type Adjustment = { day: Date; recordedAt: Date; rawNumerator: bigint; amountMinor: bigint; reversalId: string | null };
export type Terms = {
  policyId: string; dueAt: Date; firstDay: Date; principalMinor: bigint; graceDays: number; capBasisPoints: number;
};

export function calculatePenalty(input: {
  amountMinor: bigint; dueAt: Date | null; policies: Policy[]; allocations: Allocation[];
  adjustments: Adjustment[]; assessment?: Terms | null;
}, asOf: Date) {
  const cutoff = civilOrdinal(asOf);
  const { dueAt, amountMinor } = input;
  const policies = input.policies.filter(policy => ordinal(policy.startsOn) <= cutoff)
    .sort((a, b) => +a.startsOn - +b.startsOn);
  const unavailable = { gross: null, waived: null, remaining: null, numerator: zero, terms: null };
  if (!dueAt || !policies.length) return unavailable;

  const adjustments = input.adjustments.filter(event => ordinal(event.day) <= cutoff && event.recordedAt <= asOf)
    .sort((a, b) => +a.recordedAt - +b.recordedAt);
  const checkpoints = input.adjustments.filter(event => ordinal(event.day) >= ordinal(policies[0].startsOn))
    .sort((a, b) => +a.recordedAt - +b.recordedAt);
  let terms = input.assessment && ordinal(input.assessment.firstDay) <= cutoff ? input.assessment : null;
  let numerator = zero;

  const accumulate = (start: number, end: number, closedAt: Date | null) => {
    if (start > end) return;
    const changes = new Map<number, bigint>();
    const change = (event: Tranche, sign: bigint) => {
      if (event.effectiveAt > (closedAt ?? asOf)) return;
      const day = Math.max(start, civilOrdinal(event.effectiveAt) + 1);
      if (day <= end) changes.set(day, (changes.get(day) ?? zero) + sign * event.amountMinor);
    };
    for (const allocation of input.allocations) {
      if (closedAt && allocation.createdAt > closedAt) continue;
      change(allocation, -BigInt(1));
      for (const release of allocation.releases) change(release, BigInt(1));
    }

    const boundaries = new Set([start, end + 1, ...changes.keys()]);
    for (const policy of policies) {
      const policyDay = ordinal(policy.startsOn);
      if (policyDay > end) continue;
      if (policyDay >= start) boundaries.add(policyDay);
      const eligible = Math.max(policyDay, ordinal(dueAt) + policy.graceDays + 1);
      if (eligible >= start && eligible <= end) boundaries.add(eligible);
    }
    if (terms && ordinal(terms.firstDay) > start && ordinal(terms.firstDay) <= end) boundaries.add(ordinal(terms.firstDay));
    const days = [...boundaries].sort((a, b) => a - b);
    let principal = amountMinor;
    let policyIndex = 0;
    for (let index = 0; index < days.length - 1; index++) {
      const day = days[index];
      while (policyIndex + 1 < policies.length && ordinal(policies[policyIndex + 1].startsOn) <= day) policyIndex++;
      const policy = policies[policyIndex];
      principal += changes.get(day) ?? zero;
      if (principal < zero || principal > amountMinor) throw new Error("Istoricul principalului este inconsistent.");
      if (principal === zero || policy.dailyBasisPoints === 0) continue;
      if (!terms) {
        if (policy.capBasisPoints === 0 || day <= ordinal(dueAt) + policy.graceDays) continue;
        terms = { policyId: policy.id, dueAt, firstDay: new Date(day * dayLength),
          principalMinor: amountMinor, graceDays: policy.graceDays, capBasisPoints: policy.capBasisPoints };
      }
      if (day < ordinal(terms.firstDay)) continue;
      const cap = terms.principalMinor * BigInt(terms.capBasisPoints);
      const accrued = numerator + principal * BigInt(policy.dailyBasisPoints) * BigInt(days[index + 1] - day);
      numerator = accrued < cap ? accrued : cap;
    }
  };

  let start = ordinal(policies[0].startsOn);
  let closedAt: Date | null = null;
  for (const event of checkpoints) {
    const closedThrough = ordinal(event.day);
    if (closedThrough < start) continue;
    if (closedThrough > cutoff || (closedThrough === cutoff && event.recordedAt > asOf)) {
      closedAt = event.recordedAt;
      break;
    }
    numerator = event.rawNumerator;
    start = closedThrough + 1;
  }
  // Historical segments use the rows known at their first closing. The open
  // tail can reflect a late confirmation with an earlier effective bank date.
  accumulate(start, cutoff, closedAt);

  const gross = (numerator + basis / BigInt(2)) / basis;
  const waived = adjustments.reduce((total, event) => total + (event.reversalId ? -event.amountMinor : event.amountMinor), zero);
  return { gross, waived, remaining: gross - waived, numerator, terms };
}

export type PenaltyAmounts = Pick<ReturnType<typeof calculatePenalty>, "gross" | "waived" | "remaining">;

export function sumPenalties(items: readonly { penalty: PenaltyAmounts }[]) {
  const calculated = items.filter(item => item.penalty.gross !== null);
  return {
    gross: calculated.length ? calculated.reduce((sum, item) => sum + item.penalty.gross!, zero) : null,
    waived: calculated.length ? calculated.reduce((sum, item) => sum + item.penalty.waived!, zero) : null,
    remaining: calculated.length ? calculated.reduce((sum, item) => sum + item.penalty.remaining!, zero) : null,
    missing: items.length - calculated.length,
  };
}
