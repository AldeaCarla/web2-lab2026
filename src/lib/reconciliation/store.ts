import { writeAudit } from "../audit";
import type { AppEnvironment } from "../authz";
import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";
import { obligationBalance } from "../finances/calculations";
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
const obligationRelations = {
  apartment: true,
  reconciliations: { include: { transaction: { select: { amountMinor: true } } } },
} as const;

function hasCode(error: unknown, code: string) {
  return !!error && typeof error === "object" && "code" in error && error.code === code;
}

async function lockObligation(db: Prisma.TransactionClient, environment: AppEnvironment, id: string) {
  await db.$queryRaw`SELECT id FROM "Obligation"
    WHERE id = ${id}::uuid AND environment = ${environment}::"Environment" FOR UPDATE`;
}

export async function getReconciliationData(environment: AppEnvironment) {
  const [rows, obligations] = await Promise.all([
    prisma.transaction.findMany({
      where: { environment, ...(environment === "DEMO" ? { statement: { bankImportId: null } } : {}) },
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

export async function runAutomaticReconciliation(environment: AppEnvironment, actorId: string, month?: string) {
  if (environment !== "DEMO") return 0;
  const range = statementMonth(month);
  if (month && !range) throw new ReconciliationError("Luna extrasului este invalidă.");
  return prisma.$transaction(async (db) => {
    const transactions = await db.transaction.findMany({
      where: { environment, statement: { environment, periodStart: range, bankImportId: null }, amountMinor: { gt: zero }, reconciliation: null },
      include: rowRelations,
    });
    const obligations = await db.obligation.findMany({
      where: { environment, periodStart: range },
      include: obligationRelations,
    });
    const matches = findExactMatches(environment, transactions, obligations);
    if (!matches.length) {
      await writeAudit(db, actorId, environment, "reconciliation.automatic", { month: month ?? null, count: 0 });
      return 0;
    }
    const obligationIds = matches.map((match) => match.obligationId).sort();
    for (const id of obligationIds) await lockObligation(db, environment, id);
    const occupied = await db.reconciliation.findMany({
      where: { environment, obligationId: { in: obligationIds } },
      select: { obligationId: true },
    });
    const occupiedIds = new Set(occupied.map(({ obligationId }) => obligationId));
    const available = matches.filter(({ obligationId }) => !occupiedIds.has(obligationId));
    const result = available.length ? await db.reconciliation.createMany({
      data: available.map((match) => ({ ...match, environment })),
      skipDuplicates: true,
    }) : { count: 0 };
    await writeAudit(db, actorId, environment, "reconciliation.automatic", { month: month ?? null, count: result.count });
    return result.count;
  }, { isolationLevel: "ReadCommitted" });
}

function uuid(value: string) {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

export async function saveManualReconciliation(environment: AppEnvironment, transactionId: string, obligationId: string, actorId: string) {
  if (!uuid(transactionId) || !uuid(obligationId)) throw new ReconciliationError("Alege o obligație validă.");
  try {
    await prisma.$transaction(async (db) => {
      await lockObligation(db, environment, obligationId);
      const transaction = await db.transaction.findUnique({
        where: { id_environment: { id: transactionId, environment } }, include: { reconciliation: true, statement: { select: { bankImportId: true } } },
      });
      const obligation = await db.obligation.findUnique({
        where: { id_environment: { id: obligationId, environment } }, include: obligationRelations,
      });
      if (!transaction || transaction.statement.bankImportId !== null || !obligation || transaction.amountMinor <= zero) {
        throw new ReconciliationError("Asocierea este disponibilă doar pentru o încasare și o obligație din mediul activ.");
      }
      if (transaction.reconciliation) throw new ReconciliationError("Tranzacția este deja asociată.");
      const payments = obligation.reconciliations.map(({ transaction }) => transaction);
      if (transaction.amountMinor > obligationBalance(obligation.amountMinor, payments).remaining) {
        throw new ReconciliationError("Încasarea depășește suma rămasă de plată.");
      }
      const link = await db.reconciliation.create({ data: { environment, transactionId, obligationId } });
      await writeAudit(db, actorId, environment, "reconciliation.manual", { reconciliationId: link.id, transactionId, obligationId });
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (hasCode(error, "P2002")) {
      throw new ReconciliationError("Tranzacția este deja asociată.");
    }
    throw error;
  }
}

export async function cancelReconciliation(environment: AppEnvironment, id: string, actorId: string) {
  if (!uuid(id)) throw new ReconciliationError("Asocierea este invalidă.");
  await prisma.$transaction(async (db) => {
    const link = await db.reconciliation.findUnique({ where: { id, environment } });
    const result = await db.reconciliation.deleteMany({ where: { id, environment } });
    if (!link || !result.count) throw new ReconciliationError("Asocierea nu mai este disponibilă în mediul activ.");
    await writeAudit(db, actorId, environment, "reconciliation.cancelled", {
      reconciliationId: id, transactionId: link.transactionId, obligationId: link.obligationId,
    });
  });
}
