import { expenseCategory, estimatePenalty, obligationBalance } from "../finances/calculations";
import type { AppEnvironment } from "../authz";

export const reportTitles = {
  intretinere: "Lista de întreținere",
  reconciliere: "Raport de reconciliere",
  financiar: "Raport financiar",
};

export type ReportSelection = { kind: keyof typeof reportTitles; month: string };

export function parseReportSelection(kind: string | null, month: string | null): ReportSelection | null {
  const report = kind ?? "intretinere";
  const period = month ?? "toate";
  if (!Object.hasOwn(reportTitles, report) || !/^(toate|[1-9]\d{3}-(0[1-9]|1[0-2]))$/.test(period)) return null;
  return { kind: report as ReportSelection["kind"], month: period };
}

const zero = BigInt(0);
const day = (date: Date) => date.toISOString().slice(0, 10);
export const reportMonth = (date: Date) => day(date).slice(0, 7);

type Statement = {
  periodStart: Date;
  periodEnd: Date;
  openingBalanceMinor: bigint | null;
  closingBalanceMinor: bigint | null;
  transactions: { amountMinor: bigint }[];
};

export function bankSummary(statements: Statement[]) {
  const ordered = [...statements].sort((a, b) => a.periodStart.getTime() - b.periodStart.getTime());
  const opening = ordered[0]?.openingBalanceMinor ?? null;
  const closing = ordered.at(-1)?.closingBalanceMinor ?? null;
  let credits = zero;
  let debits = zero;
  const issues = new Set<string>();

  for (const [index, statement] of ordered.entries()) {
    const previous = ordered[index - 1];
    const first = statement.openingBalanceMinor;
    const last = statement.closingBalanceMinor;
    let incoming = zero;
    let outgoing = zero;
    for (const { amountMinor } of statement.transactions) {
      if (amountMinor > zero) incoming += amountMinor;
      if (amountMinor < zero) outgoing -= amountMinor;
    }
    credits += incoming;
    debits += outgoing;
    if (first === null || last === null) issues.add("Lipsesc solduri din extrase");
    else if (first + incoming - outgoing !== last) issues.add("Rulajele diferă de soldurile din extras");

    if (previous) {
      const nextDay = new Date(previous.periodEnd);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      if (day(nextDay) !== day(statement.periodStart)) issues.add("Perioadele extraselor au goluri sau suprapuneri");
      if (previous.closingBalanceMinor !== first) issues.add("Soldurile extraselor succesive diferă");
    }
  }

  if (!ordered.length) issues.add("Lipsesc extrasele");
  const difference = opening === null || closing === null ? null : closing - (opening + credits - debits);
  return { opening, closing, credits, debits, difference, confirmed: issues.size === 0 && difference === zero, issues: [...issues] };
}

export function reportObligation(
  amount: bigint,
  dueAt: Date | null,
  rate: number | null,
  payments: { bookedAt: Date; amountMinor: bigint }[],
  asOf: Date,
) {
  const booked = payments.filter((payment) => day(payment.bookedAt) <= day(asOf));
  return { ...obligationBalance(amount, booked), penalty: estimatePenalty(amount, dueAt, rate, booked, asOf) };
}

export function reportExpenses(environment: AppEnvironment, transactions: { amountMinor: bigint; description: string | null }[]) {
  const groups = new Map<string, bigint>();
  for (const { amountMinor, description } of transactions) {
    if (amountMinor >= zero) continue;
    const category = expenseCategory(environment, description);
    groups.set(category, (groups.get(category) ?? zero) - amountMinor);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "ro"));
}

export function parseReportReference(value: string | null, now = new Date()) {
  if (value === null) return now;
  const reference = new Date(value);
  return Number.isFinite(+reference) && reference.toISOString() === value && reference <= now ? reference : null;
}
