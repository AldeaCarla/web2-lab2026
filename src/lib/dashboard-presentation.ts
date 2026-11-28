import { bankSummary, reportMonth } from "./reports/model";

type Statement = Parameters<typeof bankSummary>[0][number];
type Balance = { periodStart: Date; amountMinor: bigint; paid: bigint; remaining: bigint };

const zero = BigInt(0);

export function dashboardMetrics(statements: Statement[], obligations: Balance[], selection: string) {
  const statementGroups = new Map<string, Statement[]>();
  for (const statement of statements) {
    const month = reportMonth(statement.periodStart);
    const group = statementGroups.get(month) ?? [];
    group.push(statement);
    statementGroups.set(month, group);
  }
  const months = [...new Set([...statementGroups.keys(), ...obligations.map(({ periodStart }) => reportMonth(periodStart))])].sort();
  const invalid = selection !== "toate" && !months.includes(selection);
  const bankRows = selection === "toate" ? statements : statementGroups.get(selection) ?? [];
  const balances = selection === "toate" ? obligations : obligations.filter(({ periodStart }) => reportMonth(periodStart) === selection);
  const counts = [0, 0, 0];
  let remaining = zero;
  for (const row of balances) {
    remaining += row.remaining;
    if (row.remaining === zero) counts[0]++;
    else if (row.paid > zero) counts[1]++;
    else counts[2]++;
  }
  return {
    months,
    invalid,
    bank: bankRows.length ? bankSummary(bankRows) : null,
    remaining: balances.length ? remaining : null,
    counts,
    series: months.map((month) => {
      const group = statementGroups.get(month);
      return { month, bank: group ? bankSummary(group) : null };
    }),
  };
}

export function memberTotals(obligations: Balance[]) {
  const paidByMonth = new Map<string, boolean>();
  let paid = zero;
  let remaining = zero;
  for (const row of obligations) {
    const month = reportMonth(row.periodStart);
    paidByMonth.set(month, (paidByMonth.get(month) ?? true) && row.remaining === zero);
    paid += row.paid;
    remaining += row.remaining;
  }
  const paidMonths = [...paidByMonth.values()].filter(Boolean).length;
  return { paid, remaining, paidMonths };
}
