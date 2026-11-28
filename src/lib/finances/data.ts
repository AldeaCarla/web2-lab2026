import { allocationPayments } from "../reconciliation/allocation-history";
import type { AppEnvironment } from "../authz";
import { prisma } from "../prisma";
import { stage5BankLabel } from "../imports/scope.mjs";
import { monthOf } from "../reconciliation/matching";
import { estimatePenalty, expenseCategory, obligationBalance } from "./calculations";

const zero = BigInt(0);

export async function getFinances(environment: AppEnvironment, asOf = new Date()) {
  const [apartments, obligations, debits, setting, lastStatement] = await Promise.all([
    prisma.apartment.count({ where: { environment } }),
    prisma.obligation.findMany({
      where: { environment },
      include: {
        apartment: { select: { label: true } },
        reconciliations: { include: { releases: true } },
      },
      orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }],
    }),
    prisma.transaction.findMany({
      where: { environment, amountMinor: { lt: zero }, returnDebit: null, returnPending: false, ...(environment === "DEMO" ? { statement: { bankImportId: null } } : {}) },
      select: { amountMinor: true, bookedAt: true, description: true },
    }),
    environment === "DEMO" ? prisma.penaltySetting.findUnique({ where: { environment } }) : null,
    environment === "DEMO" ? prisma.statement.findFirst({
      where: { environment, closingBalanceMinor: { not: null }, bankAccount: { label: stage5BankLabel } },
      orderBy: { periodEnd: "desc" },
      select: { closingBalanceMinor: true },
    }) : null,
  ]);
  const dailyBasisPoints = setting?.dailyBasisPoints ?? null;
  const balances = obligations.map(({ reconciliations, ...obligation }) => {
    const payments = allocationPayments(reconciliations, asOf);
    return {
      ...obligation,
      ...obligationBalance(obligation.amountMinor, payments),
      penalty: estimatePenalty(obligation.amountMinor, obligation.dueAt, dailyBasisPoints, payments, asOf),
    };
  });

  const expenseRows = new Map<string, { month: string; category: string; amount: bigint }>();
  let suppliers = zero;
  let fees = zero;
  let uncategorized = zero;
  for (const debit of debits) {
    const month = monthOf(debit.bookedAt);
    const category = expenseCategory(environment, debit.description);
    const key = `${month}:${category}`;
    const amount = -debit.amountMinor;
    const current = expenseRows.get(key);
    expenseRows.set(key, { month, category, amount: amount + (current?.amount ?? zero) });
    if (category === "Comisioane bancare") fees += amount;
    else if (category === "Necategorizate") uncategorized += amount;
    else suppliers += amount;
  }
  const expenses = [...expenseRows.values()].sort((a, b) => a.month.localeCompare(b.month) || a.category.localeCompare(b.category, "ro"));

  return {
    apartments,
    balances,
    dailyBasisPoints,
    expenses,
    suppliers,
    fees,
    uncategorized,
    closingBalance: lastStatement?.closingBalanceMinor ?? null,
    asOf,
  };
}
