import type { AppEnvironment } from "../authz";
import { prisma } from "../prisma";
import { findExactMatches } from "./matching";

const zero = BigInt(0);

export class ReconciliationError extends Error {}

export function statementMonth(value: string | undefined) {
  if (!value || !/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(value)) return undefined;
  const start = new Date(`${value}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { gte: start, lt: end };
}

const rowRelations = {
  statement: { include: { bankAccount: true } },
  reconciliation: { include: { obligation: { include: { apartment: true } } } },
} as const;
const obligationRelations = { apartment: true, reconciliation: true } as const;

export async function getReconciliationData(environment: AppEnvironment) {
  const [rows, obligations] = await Promise.all([
    prisma.transaction.findMany({
      where: { environment },
      include: rowRelations,
      orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
    }),
    prisma.obligation.findMany({
      where: { environment },
      include: obligationRelations,
      orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }],
    }),
  ]);
  return { rows, obligations };
}

export async function runAutomaticReconciliation(environment: AppEnvironment, month?: string) {
  if (environment !== "DEMO") return 0;
  const range = statementMonth(month);
  if (month && !range) throw new ReconciliationError("Luna extrasului este invalidă.");
  return prisma.$transaction(async (db) => {
    const transactions = await db.transaction.findMany({
      where: { environment, statement: { environment, periodStart: range }, amountMinor: { gt: zero }, reconciliation: null },
      include: rowRelations,
    });
    const obligations = await db.obligation.findMany({
      where: { environment, periodStart: range },
      include: obligationRelations,
    });
    const matches = findExactMatches(environment, transactions, obligations);
    if (!matches.length) return 0;
    const result = await db.reconciliation.createMany({
      data: matches.map((match) => ({ ...match, environment })),
      skipDuplicates: true,
    });
    return result.count;
  });
}

function uuid(value: string) {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

export async function saveManualReconciliation(environment: AppEnvironment, transactionId: string, obligationId: string) {
  if (!uuid(transactionId) || !uuid(obligationId)) throw new ReconciliationError("Alege o obligație validă.");
  try {
    await prisma.$transaction(async (db) => {
      const [transaction, obligation] = await Promise.all([
        db.transaction.findUnique({ where: { id_environment: { id: transactionId, environment } }, include: { reconciliation: true } }),
        db.obligation.findUnique({ where: { id_environment: { id: obligationId, environment } }, include: { reconciliation: true } }),
      ]);
      if (!transaction || !obligation || transaction.amountMinor <= zero) {
        throw new ReconciliationError("Asocierea este disponibilă doar pentru o încasare și o obligație din mediul activ.");
      }
      if (transaction.reconciliation || obligation.reconciliation) {
        throw new ReconciliationError("Tranzacția sau obligația este deja asociată.");
      }
      if (transaction.amountMinor !== obligation.amountMinor) {
        throw new ReconciliationError("Obligația trebuie să aibă aceeași sumă cu încasarea.");
      }
      await db.reconciliation.create({ data: { environment, transactionId, obligationId } });
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      throw new ReconciliationError("Tranzacția sau obligația este deja asociată.");
    }
    throw error;
  }
}

export async function cancelReconciliation(environment: AppEnvironment, id: string) {
  if (!uuid(id)) throw new ReconciliationError("Asocierea este invalidă.");
  const result = await prisma.reconciliation.deleteMany({ where: { id, environment } });
  if (!result.count) throw new ReconciliationError("Asocierea nu mai este disponibilă în mediul activ.");
}
