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
