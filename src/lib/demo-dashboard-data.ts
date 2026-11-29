import { allocationPayments, availableTranches } from "./reconciliation/allocation-history";
import { dashboardMetrics } from "./dashboard-presentation";
import { obligationBalance } from "./finances/calculations";
import { loadPenaltySettings, obligationPenalty, penaltyRelations } from "./finances/penalty-data";
import { civilDay, sumPenalties } from "./finances/penalties";
import { reportMonth } from "./reports/model";
import { prisma } from "./prisma";
import { importEnvironment, stage5BankLabel } from "./imports/scope.mjs";

export async function getDemoDashboardSummary() {
  const stage5Statements = { environment: importEnvironment, bankAccount: { label: stage5BankLabel } };
  const [apartmentCount, obligationTotals, obligationsByPeriod, statementCount, transactionCount,
    evidenceCount, credits, latestStatement] =
    await Promise.all([
      prisma.apartment.count({ where: { environment: "DEMO" } }),
      prisma.obligation.aggregate({
        where: { environment: "DEMO" },
        _count: { _all: true },
        _sum: { amountMinor: true },
      }),
      prisma.obligation.groupBy({
        by: ["periodStart"],
        where: { environment: "DEMO" },
        _count: { _all: true },
        _sum: { amountMinor: true },
        orderBy: { periodStart: "asc" },
      }),
      prisma.statement.count({ where: { environment: "DEMO" } }),
      prisma.transaction.count({ where: { environment: "DEMO" } }),
      prisma.importDocument.count({ where: { environment: importEnvironment, kind: "RESIDENT" } }),
      prisma.transaction.aggregate({
        where: { environment: importEnvironment, statement: stage5Statements, amountMinor: { gt: BigInt(0) } },
        _sum: { amountMinor: true },
      }),
      prisma.statement.findFirst({
        where: stage5Statements,
        orderBy: { periodEnd: "desc" },
        select: { closingBalanceMinor: true },
      }),
    ]);

  return {
    apartmentCount,
    obligationCount: obligationTotals._count._all,
    totalObligationMinor: obligationTotals._sum.amountMinor ?? BigInt(0),
    periodCount: obligationsByPeriod.length,
    obligationsByPeriod: obligationsByPeriod.map((period) => ({
      periodStart: period.periodStart,
      count: period._count._all,
      totalMinor: period._sum.amountMinor ?? BigInt(0),
    })),
    statementCount,
    transactionCount,
    evidenceCount,
    creditsMinor: credits._sum.amountMinor ?? BigInt(0),
    closingBalanceMinor: latestStatement?.closingBalanceMinor ?? null,
  };
}

export function formatMinorAsRon(amountMinor: bigint) {
  const hundred = BigInt(100);
  const zero = BigInt(0);
  const sign = amountMinor < zero ? "−" : "";
  const absoluteAmount = amountMinor < zero ? -amountMinor : amountMinor;
  const lei = absoluteAmount / hundred;
  const bani = String(absoluteAmount % hundred).padStart(2, "0");
  const formattedLei = new Intl.NumberFormat("ro-RO").format(lei);

  return `${sign}${formattedLei},${bani} RON`;
}

export function formatDemoPeriod(date: Date) {
  return new Intl.DateTimeFormat("ro-RO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// Dashboard-specific read, with the same statement and obligation cutoffs as reports.
export async function getDemoDashboardMetrics(selection: string, asOf = new Date()) {
  return prisma.$transaction(async (db) => {
    const statements = await db.statement.findMany({
      where: { environment: importEnvironment, bankAccount: { label: stage5BankLabel } },
      select: {
        periodStart: true, periodEnd: true, openingBalanceMinor: true, closingBalanceMinor: true,
        transactions: { select: { amountMinor: true } },
      },
    });
    const obligations = await db.obligation.findMany({
      where: { environment: "DEMO" },
      include: penaltyRelations,
    });
    const settings = await loadPenaltySettings(db, "DEMO");
    const balances = obligations.map(obligation => ({
      periodStart: obligation.periodStart, amountMinor: obligation.amountMinor,
      ...obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, asOf)),
      penalty: obligationPenalty(obligation, settings, asOf),
    }));
    const selected = balances.filter(row => selection === "toate" || reportMonth(row.periodStart) === selection);
    const historical = selected.filter(row => row.penalty.historical !== null);
    const advances = await db.transaction.findMany({
      where: { environment: "DEMO", identification: { isNot: null }, OR: [{ wrongTransferAt: null }, { wrongTransferAt: { gt: asOf } }], amountMinor: { gt: BigInt(0) }, bookedAt: { lte: asOf } },
      include: { reconciliations: { include: { releases: true } }, returns: true },
    });
    const advanceMinor = advances.reduce((sum, row) =>
      availableTranches(row.amountMinor, row.bookedAt, row.reconciliations, row.returns, asOf)
        .reduce((total, item) => total + item.amountMinor, sum), BigInt(0));
    return { ...dashboardMetrics(statements, balances, selection), advanceMinor,
      penalty: sumPenalties(selected),
      penaltyReference: civilDay(asOf),
      historicalPenalty: historical.length ? historical.reduce((sum, row) => sum + row.penalty.historical!, BigInt(0)) : null,
    };
  }, { isolationLevel: "RepeatableRead" });
}
