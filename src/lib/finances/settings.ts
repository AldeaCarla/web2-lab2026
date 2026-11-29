import { lockFinancialEnvironment } from "../reconciliation/lock";
import { lockAdminChanges } from "../account-management";
import { writeAudit } from "../audit";
import { prisma } from "../prisma";
import { maskIbans } from "../reconciliation/iban";
import type { Prisma } from "../../generated/prisma/client";
import { fixPenaltyTerms, loadPenaltySettings, penaltyRelations, penaltyVersion } from "./penalty-data";
import { civilDay } from "./penalties";

const environment = "DEMO";

export class PenaltyError extends Error {}

async function withAdministrator<T>(actorId: string, work: (db: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async db => {
    await lockAdminChanges(db);
    await lockFinancialEnvironment(db, environment);
    const actor = await db.user.findFirst({
      where: { id: actorId, disabledAt: null, grants: { some: { environment, role: { code: "administrator" } } } },
      select: { id: true },
    });
    if (!actor) throw new PenaltyError("Acces interzis.");
    return work(db);
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
}

export async function publishDemoPenaltyPolicy(actorId: string, policy: {
  startsOn: Date; dailyBasisPoints: number; capBasisPoints: number; graceDays: number;
}, confirmed: boolean) {
  return withAdministrator(actorId, async db => {
    const now = new Date();
    if (!confirmed || !Number.isFinite(+policy.startsOn) || policy.startsOn.toISOString().slice(0, 10) <= civilDay(now)
      || ![policy.dailyBasisPoints, policy.capBasisPoints].every(rate => Number.isInteger(rate) && rate >= 0 && rate <= 10000)
      || !Number.isInteger(policy.graceDays) || policy.graceDays < 0 || policy.graceDays > 2_147_483_647) {
      throw new PenaltyError("Confirmă valorile și alege o dată începând de mâine.");
    }
    if (await db.penaltyPolicyVersion.findUnique({ where: { environment_startsOn: { environment, startsOn: policy.startsOn } } })) {
      throw new PenaltyError("Există deja o versiune pentru această dată.");
    }
    const row = await db.penaltyPolicyVersion.create({ data: { ...policy, environment, actorId, recordedAt: now } });
    await writeAudit(db, actorId, environment, "penalty.policy.published", {
      policyId: row.id, startsOn: row.startsOn.toISOString().slice(0, 10),
      dailyBasisPoints: row.dailyBasisPoints, capBasisPoints: row.capBasisPoints, graceDays: row.graceDays,
    });
  });
}

async function loadForWrite(db: Prisma.TransactionClient, id: string, version: string) {
  const obligation = await db.obligation.findUnique({
    where: { id_environment: { id, environment } }, include: penaltyRelations,
  });
  if (!obligation) throw new PenaltyError("Obligația nu există în mediul activ.");
  const settings = await loadPenaltySettings(db, environment);
  const now = new Date();
  if (version !== penaltyVersion(obligation, settings, now)) {
    throw new PenaltyError("Datele s-au schimbat. Reîncarcă pagina și verifică sumele.");
  }
  return { obligation, settings, now };
}

export async function setDemoDueDate(actorId: string, id: string, dueAt: Date | null, version: string) {
  const saved = await withAdministrator(actorId, async db => {
    const { obligation, settings, now } = await loadForWrite(db, id, version);
    const value = await fixPenaltyTerms(db, obligation, settings, now);
    if (value.terms || obligation.penaltyAssessment) return false;
    await db.obligation.update({ where: { id_environment: { id, environment } }, data: { dueAt } });
    await writeAudit(db, actorId, environment, "penalty.dueDate.changed", {
      obligationId: id, previous: obligation.dueAt?.toISOString().slice(0, 10) ?? null, next: dueAt?.toISOString().slice(0, 10) ?? null,
    });
    return true;
  });
  if (!saved) throw new PenaltyError("Scadența este fixată de prima acumulare.");
}

export async function adjustDemoPenalty(actorId: string, id: string, amount: bigint, reason: string, version: string, reversalId: string | null) {
  return withAdministrator(actorId, async db => {
    if (amount <= BigInt(0) || !reason.trim() || reason.trim().length > 200) {
      throw new PenaltyError("Introdu o sumă pozitivă și o justificare de cel mult 200 de caractere.");
    }
    const { obligation, settings, now } = await loadForWrite(db, id, version);
    const value = await fixPenaltyTerms(db, obligation, settings, now);
    if (!value.terms || value.gross === null || value.remaining === null) throw new PenaltyError("Penalitatea este necalculată.");
    if (reversalId) {
      const original = obligation.penaltyAdjustments.find(event => event.id === reversalId && !event.reversalId);
      if (!original) throw new PenaltyError("Anularea nu aparține acestei obligații.");
      const corrected = obligation.penaltyAdjustments.filter(event => event.reversalId === reversalId)
        .reduce((sum, event) => sum + event.amountMinor, BigInt(0));
      if (amount > original.amountMinor - corrected) throw new PenaltyError("Suma depășește partea care poate fi corectată.");
    } else if (amount > value.remaining) {
      throw new PenaltyError("Suma depășește penalitatea rămasă.");
    }
    const row = await db.penaltyAdjustment.create({ data: {
      obligationId: id, environment, amountMinor: amount, grossMinor: value.gross,
      remainingMinor: value.remaining + (reversalId ? amount : -amount),
      rawNumerator: value.numerator.toString(), day: new Date(civilDay(now)), recordedAt: now,
      reason: maskIbans(reason.trim()), actorId, reversalId,
    } });
    await writeAudit(db, actorId, environment, reversalId ? "penalty.corrected" : "penalty.waived", {
      adjustmentId: row.id, obligationId: id, reversalId, amountMinor: amount.toString(),
      grossMinor: row.grossMinor.toString(), remainingMinor: row.remainingMinor.toString(), day: civilDay(now),
    });
  });
}
