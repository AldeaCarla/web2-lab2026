import { allocationPayments } from "../reconciliation/allocation-history";
import type { AppEnvironment } from "../authz";
import { prisma } from "../prisma";
import { stage5BankLabel } from "../imports/scope.mjs";
import { monthOf } from "../reconciliation/matching";
import { expenseCategory, obligationBalance } from "./calculations";

import { loadPenaltySettings, obligationPenalty, penaltyRelations, penaltyVersion } from "./penalty-data";

const zero = BigInt(0);

export async function getFinances(environment: AppEnvironment, asOf = new Date(), showAdjustmentAuthors = false) {
  return prisma.$transaction(async db => {
    const apartments = await db.apartment.count({ where: { environment } });
    const obligations = await db.obligation.findMany({
      where: { environment },
      include: { ...penaltyRelations, apartment: { select: { label: true } } },
      orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }],
    });
    const debits = await db.transaction.findMany({
      where: { environment, amountMinor: { lt: zero }, returnDebit: null, returnPending: false, ...(environment === "DEMO" ? { statement: { bankImportId: null } } : {}) },
      select: { amountMinor: true, bookedAt: true, description: true },
    });
    const settings = await loadPenaltySettings(db, environment);
    const lastStatement = environment === "DEMO" ? await db.statement.findFirst({
      where: { environment, closingBalanceMinor: { not: null }, bankAccount: { label: stage5BankLabel } },
      orderBy: { periodEnd: "desc" },
      select: { closingBalanceMinor: true },
    }) : null;
    const balances = obligations.map(obligation => ({
      id: obligation.id, apartment: obligation.apartment, periodStart: obligation.periodStart,
      amountMinor: obligation.amountMinor, dueAt: obligation.dueAt,
      ...obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, asOf)),
      penalty: obligationPenalty(obligation, settings, asOf),
      adjustments: obligation.penaltyAdjustments,
      version: penaltyVersion(obligation, settings, asOf),
    }));

    const actorIds = [...new Set(balances.flatMap(item => item.adjustments.map(event => event.actorId)))];
    const authors = showAdjustmentAuthors && environment === "DEMO" && actorIds.length
      ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, displayName: true } })
      : [];
    const adjustmentAuthors = new Map(authors.map(({ id, displayName }) => [id, displayName]));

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
      settings,
      adjustmentAuthors,
      expenses,
      suppliers,
      fees,
      uncategorized,
      closingBalance: lastStatement?.closingBalanceMinor ?? null,
      asOf,
    };
  }, { isolationLevel: "RepeatableRead" });
}
