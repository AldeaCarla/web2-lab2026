import { beforePenaltyAllocation } from "../finances/penalty-data";
import { createHash } from "node:crypto";
import { lockAdminChanges } from "../account-management";
import { writeAudit } from "../audit";
import type { AppEnvironment } from "../authz";
import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";
import { obligationBalance } from "../finances/calculations";
import { bankImportsEnabled } from "../imports/bank/activation";
import { matchPayment, paymentReference, repeatedPaymentIndices } from "./advanced-matching";
import { ibanRuleKey, maskIbans } from "./iban";
import { findExactMatches } from "./matching";
import { allocationPayments, availableTranches, distributePayment, planAllocation, planReturn } from "./allocation-history";
import { lockFinancialEnvironment } from "./lock";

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
  identification: true,
  returns: true,
  returnDebit: true,
  reconciliations: { include: { releases: true, obligation: { include: { apartment: true } } } },
} as const;
const obligationRelations = {
  apartment: true,
  reconciliations: { include: { releases: true } },
} as const;

function activeAllocations<T extends { amountMinor: bigint; releases: { amountMinor: bigint }[] }>(rows: T[]) {
  return rows.filter(({ amountMinor, releases }) => amountMinor > releases.reduce((sum, release) => sum + release.amountMinor, zero));
}

function visibility(environment: AppEnvironment) {
  return environment === "DEMO" && !bankImportsEnabled() ? { bankImportId: null } : {};
}

export function allocationVersion(rows: readonly { id: string; amountMinor: bigint; releases: readonly { amountMinor: bigint; effectiveAt: Date }[] }[], returns: readonly { amountMinor: bigint; effectiveAt: Date }[] = []) {
  const values = rows.map(({ id, amountMinor, releases }) =>
    [id, amountMinor.toString(), releases.map((item) => item.amountMinor + "@" + item.effectiveAt.toISOString()).sort()]).sort();
  return createHash("sha256").update(JSON.stringify([values, returns.map((item) => item.amountMinor + "@" + item.effectiveAt.toISOString()).sort()])).digest("hex");
}

export async function getReconciliationData(environment: AppEnvironment) {
  const [transactions, obligations, apartments] = await Promise.all([
    prisma.transaction.findMany({
      where: { environment, statement: visibility(environment) },
      include: rowRelations,
      orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
    }),
    prisma.obligation.findMany({
      where: { environment },
      include: obligationRelations,
      orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }],
    }),
    prisma.apartment.findMany({ where: { environment }, select: { id: true, label: true, code: true }, orderBy: [{ label: "asc" }, { id: "asc" }] }),
  ]);
  const rows = transactions.map((row) => ({
    ...row,
    reconciliation: activeAllocations(row.reconciliations)[0] ?? null,
  }));
  const advanced = environment === "DEMO" && bankImportsEnabled() ? await prepareAdvanced(prisma, environment) : null;
  const suggestions = new Map(advanced?.transactions.map((row, index) => [row.id, advanced.suggestion(index)]));
  return { rows, obligations, apartments, suggestions };
}

function uuid(value: string) {
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

async function allocationTransaction<T>(environment: AppEnvironment, actorId: string, work: (db: Prisma.TransactionClient) => Promise<T>, administratorOnly = false) {
  return prisma.$transaction(async (db) => {
    await lockAdminChanges(db);
    await lockFinancialEnvironment(db, environment);
    const actor = await db.user.findUnique({
      where: { id: actorId },
      select: { disabledAt: true, grants: { where: { environment }, select: { role: { select: { code: true } } } } },
    });
    if (!actor || actor.disabledAt || !actor.grants.some(({ role }) => (role.code === "administrator" || (!administratorOnly && role.code === "casier")))) {
      throw new ReconciliationError("Acces interzis.");
    }
    return work(db);
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
}

export async function runAutomaticReconciliation(environment: AppEnvironment, actorId: string, month?: string, accountId?: string) {
  if (environment !== "DEMO") return 0;
  const range = statementMonth(month);
  if (month && !range) throw new ReconciliationError("Luna extrasului este invalidă.");
  return allocationTransaction(environment, actorId, async (db) => {
    const transactions = await db.transaction.findMany({
      where: { environment, statement: { environment, periodStart: range, bankAccountId: accountId, bankImportId: null }, amountMinor: { gt: zero }, identification: null, returns: { none: {} } },
      include: rowRelations,
    });
    const obligations = await db.obligation.findMany({
      where: { environment, periodStart: range },
      include: obligationRelations,
    });
    const matches = findExactMatches(environment, transactions.map((row) => ({ ...row, reconciliation: null })), obligations);
    const txById = new Map(transactions.map((row) => [row.id, row]));
    const obligationsById = new Map(obligations.map((row) => [row.id, row]));
    for (const match of matches) {
      const transaction = txById.get(match.transactionId)!;
      const apartmentId = obligationsById.get(match.obligationId)!.apartmentId;
      const { transactionId, score, explanation } = match;
      await db.paymentIdentification.create({ data: { environment, apartmentId, transactionId, score, explanation } });
      await db.reconciliation.create({ data: {
        ...match, environment, apartmentId, createdAt: await beforePenaltyAllocation(db, environment, match.obligationId), amountMinor: transaction.amountMinor, effectiveAt: transaction.bookedAt,
      } });
    }
    const advanced = bankImportsEnabled() ? await runAdvanced(db, environment, range, accountId) : 0;
    const count = matches.length + advanced;
    await writeAudit(db, actorId, environment, "reconciliation.automatic", { month: month ?? null, count });
    return count;
  });
}

export async function saveManualReconciliation(
  environment: AppEnvironment, transactionId: string, obligationId: string, actorId: string,
  amountMinor?: bigint, reason?: string, applyAdvance = false, preview?: { credit: string; obligation: string },
) {
  if (!uuid(transactionId) || !uuid(obligationId)) throw new ReconciliationError("Alege o obligație validă.");
  return allocationTransaction(environment, actorId, async (db) => {
    const transaction = await db.transaction.findFirst({
      where: { id: transactionId, environment, statement: visibility(environment) }, include: rowRelations,
    });
    const obligation = await db.obligation.findUnique({
      where: { id_environment: { id: obligationId, environment } }, include: obligationRelations,
    });
    if (!transaction || !obligation || transaction.amountMinor <= zero || transaction.wrongTransferAt) {
      throw new ReconciliationError("Alege o încasare și o obligație din mediul activ.");
    }
    if (preview && (preview.credit !== allocationVersion(transaction.reconciliations, transaction.returns)
      || preview.obligation !== allocationVersion(obligation.reconciliations))) throw new ReconciliationError("Previzualizarea a expirat. Reîncarcă pagina.");
    if (applyAdvance && !transaction.identification) throw new ReconciliationError("Confirmă încasarea înainte de a aplica avansul.");
    if (amountMinor === undefined && transaction.identification) throw new ReconciliationError("Tranzacția este deja identificată.");
    if (transaction.identification && transaction.identification.apartmentId !== obligation.apartmentId) {
      throw new ReconciliationError("Obligația aparține altui apartament.");
    }
    if (!transaction.identification && transaction.returns.length) throw new ReconciliationError("Încasarea a fost clasificată ca transfer greșit.");
    if (amountMinor !== undefined && (!reason?.trim() || reason.length > 200)) throw new ReconciliationError("Justificarea este obligatorie.");
    const now = new Date();
    const amount = amountMinor ?? transaction.amountMinor;
    const tranches = availableTranches(transaction.amountMinor, transaction.bookedAt, transaction.reconciliations, transaction.returns, now);
    const plan = planAllocation(tranches, amount);
    if (!plan) throw new ReconciliationError("Suma depășește disponibilul încasării.");
    const payments = allocationPayments(obligation.reconciliations, now);
    const planned = plan.map(({ effectiveAt, amountMinor }) => ({
      bookedAt: applyAdvance || (transaction.identification && effectiveAt.getTime() === transaction.bookedAt.getTime()) ? now : effectiveAt,
      amountMinor,
    }));
    for (const day of [...payments, ...planned].map(({ bookedAt }) => bookedAt)) {
      if (obligationBalance(obligation.amountMinor, [...payments, ...planned].filter(({ bookedAt }) => bookedAt <= day)).remaining < zero) {
        throw new ReconciliationError("Suma depășește principalul rămas la data alocării.");
      }
    }
    if (!transaction.identification) await db.paymentIdentification.create({ data: {
      environment, transactionId, apartmentId: obligation.apartmentId, explanation: reason ? maskIbans(reason.trim()) : undefined,
    } });
    for (const tranche of planned) {
      const link = await db.reconciliation.create({ data: {
        environment, transactionId, obligationId, apartmentId: obligation.apartmentId,
        createdAt: await beforePenaltyAllocation(db, environment, obligationId), amountMinor: tranche.amountMinor, effectiveAt: tranche.bookedAt, explanation: reason ? maskIbans(reason.trim()) : undefined,
      } });
      await writeAudit(db, actorId, environment, "reconciliation.manual", {
        reconciliationId: link.id, transactionId, obligationId, amountMinor: tranche.amountMinor.toString(),
      });
    }
  });
}

export async function cancelReconciliation(
  environment: AppEnvironment, id: string, actorId: string, amountMinor?: bigint, reason?: string,
) {
  if (!uuid(id) || !reason?.trim() || reason.length > 200) throw new ReconciliationError("Alege alocarea și completează justificarea.");
  return allocationTransaction(environment, actorId, async (db) => {
    const link = await db.reconciliation.findUnique({ where: { id, environment }, include: { releases: true } });
    if (!link) throw new ReconciliationError("Alocarea nu este disponibilă în mediul activ.");
    const available = link.amountMinor - link.releases.reduce((sum, release) => sum + release.amountMinor, zero);
    const amount = amountMinor ?? available;
    await beforePenaltyAllocation(db, environment, link.obligationId);
    const effectiveAt = new Date();
    if (amount <= zero || amount > available || effectiveAt < link.effectiveAt) throw new ReconciliationError("Suma anulată este invalidă.");
    const release = await db.allocationRelease.create({ data: { allocationId: id, environment, amountMinor: amount, effectiveAt, reason: maskIbans(reason.trim()) } });
    await writeAudit(db, actorId, environment, "reconciliation.cancelled", {
      reconciliationId: id, transactionId: link.transactionId, obligationId: link.obligationId,
      releaseId: release.id, amountMinor: amount.toString(), effectiveAt: effectiveAt.toISOString(), reason: maskIbans(reason.trim()),
    });
  });
}

export async function saveReturn(environment: AppEnvironment, creditId: string, debitId: string, actorId: string, reason: string, wrongTransfer = false) {
  if (!uuid(creditId) || !uuid(debitId) || !reason.trim() || reason.length > 200) throw new ReconciliationError("Alege tranzacțiile și completează justificarea.");
  return allocationTransaction(environment, actorId, async (db) => {
    const [credit, debit] = await Promise.all([creditId, debitId].map((id) => db.transaction.findFirst({
      where: { id, environment, statement: visibility(environment) }, include: rowRelations,
    })));
    const now = new Date();
    if (!credit || !debit || credit.amountMinor <= zero || debit.amountMinor >= zero || debit.returnDebit
      || debit.bookedAt < credit.bookedAt || debit.bookedAt > now) throw new ReconciliationError("Perechea de returnare este invalidă.");
    const wrong = wrongTransfer || !credit.identification || credit.wrongTransferAt !== null;
    if (wrong && activeAllocations(credit.reconciliations).length > 0) {
      throw new ReconciliationError("Anulează alocările active înainte de a clasifica încasarea drept transfer greșit.");
    }
    const tranches = availableTranches(credit.amountMinor, credit.bookedAt, credit.reconciliations, credit.returns, now);
    const plan = planReturn(tranches, -debit.amountMinor, debit.bookedAt);
    if (!plan) throw new ReconciliationError("Suma depășește disponibilul. Corectează alocările înainte de returnare.");
    if (wrong && !credit.wrongTransferAt) await db.transaction.update({
      where: { id_environment: { id: creditId, environment } }, data: { wrongTransferAt: now },
    });
    await db.bankReturn.create({ data: { ...plan, environment, creditId, debitId, reason: maskIbans(reason.trim()) } });
    await writeAudit(db, actorId, environment, "reconciliation.return", {
      creditId, debitId, bookedAt: debit.bookedAt.toISOString(), effectiveAt: plan.effectiveAt.toISOString(), amountMinor: plan.amountMinor.toString(), wrongTransfer: wrong, reason: maskIbans(reason.trim()),
    });
  });
}


export async function markPendingReturn(environment: AppEnvironment, debitId: string, actorId: string, reason: string) {
  if (!uuid(debitId) || !reason.trim() || reason.length > 200) throw new ReconciliationError("Alege debitul și completează justificarea.");
  return allocationTransaction(environment, actorId, async (db) => {
    const changed = await db.transaction.updateMany({
      where: { id: debitId, environment, amountMinor: { lt: zero }, returnDebit: null, statement: visibility(environment) },
      data: { returnPending: true },
    });
    if (!changed.count) throw new ReconciliationError("Debitul nu este disponibil.");
    await writeAudit(db, actorId, environment, "reconciliation.return.pending", { debitId, reason: maskIbans(reason.trim()) });
  });
}

export async function saveReconciliationSettings(environment: AppEnvironment, actorId: string, automaticThreshold: number, manualThreshold: number, newestFirst: boolean) {
  if (![automaticThreshold, manualThreshold].every(Number.isInteger) || manualThreshold < 0 || automaticThreshold > 100 || manualThreshold >= automaticThreshold) {
    throw new ReconciliationError("Pragurile sunt invalide.");
  }
  return allocationTransaction(environment, actorId, async (db) => {
    const previous = await db.reconciliationSetting.findUnique({ where: { environment } });
    const next = { automaticThreshold, manualThreshold, newestFirst };
    await db.reconciliationSetting.upsert({ where: { environment }, create: { environment, ...next }, update: next });
    await writeAudit(db, actorId, environment, "reconciliation.settings", {
      previous: previous ? { automaticThreshold: previous.automaticThreshold, manualThreshold: previous.manualThreshold, newestFirst: previous.newestFirst } : null,
      next,
    });
  }, true);
}


async function prepareAdvanced(db: Prisma.TransactionClient, environment: AppEnvironment, range?: ReturnType<typeof statementMonth>, accountId?: string) {
  const [transactions, apartments, rules, setting] = await Promise.all([
    db.transaction.findMany({
      where: { environment, amountMinor: { gt: zero }, statement: { bankImportId: { not: null }, bankAccountId: accountId, periodStart: range } },
      include: { identification: true, returns: true, statement: true },
      orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
    }),
    db.apartment.findMany({ where: { environment }, include: {
      assignments: { include: { member: true } },
      obligations: { include: { reconciliations: { include: { releases: true } } } },
    } }),
    db.apartmentIbanRule.findMany({ where: { environment, disabledAt: null } }),
    db.reconciliationSetting.findUnique({ where: { environment } }),
  ]);
  const thresholds = { automatic: setting?.automaticThreshold ?? 95, manual: setting?.manualThreshold ?? 60 };
  const now = new Date();
  const candidates = (bookedAt: Date) => apartments.map((apartment) => ({
    id: apartment.id, code: apartment.code,
    names: apartment.assignments.filter(({ validFrom, validTo }) => validFrom <= bookedAt && (!validTo || bookedAt < validTo)).map(({ member }) => member.displayName),
    obligations: apartment.obligations.map((obligation) => ({
      id: obligation.id, month: obligation.periodStart.toISOString().slice(0, 7),
      remaining: obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, now)).remaining,
    })),
  }));
  const evidence = transactions.map((row) => {
    const key = ibanRuleKey(environment, row.payerIban);
    return {
      ...paymentReference(row.reference, row.description), payerName: row.payerName, amountMinor: row.amountMinor,
      ibanApartmentIds: key ? rules.filter(({ digest, apartmentId, createdAt }) => {
        if (digest !== key.digest) return false;
        const assignments = apartments.find(({ id }) => id === apartmentId)?.assignments ?? [];
        if (!assignments.length) return true;
        const at = (date: Date) => assignments.filter(({ validFrom, validTo }) => validFrom <= date && (!validTo || date < validTo));
        const current = at(now), original = at(createdAt), booked = at(row.bookedAt);
        return current.length === 1 && original.length === 1 && booked.length === 1
          && current[0].id === original[0].id && current[0].id === booked[0].id;
      }).map(({ apartmentId }) => apartmentId) : [],
      repeated: false,
    };
  });
  const repeated = repeatedPaymentIndices(evidence.map(({ codes, ibanApartmentIds, months, amountMinor }, index) => {
    const explicit = codes.length === 1 ? apartments.find(({ code }) => code.toLowerCase() === codes[0].toLowerCase())?.id : undefined;
    const target = transactions[index].identification?.apartmentId ?? explicit ?? (ibanApartmentIds.length === 1 ? ibanApartmentIds[0] : undefined);
    return target ? JSON.stringify([target, amountMinor.toString(), months[0] ?? transactions[index].bookedAt.toISOString().slice(0, 7)]) : null;
  }));
  return {
    transactions, apartments, setting, evidence, now,
    suggestion: (index: number) => matchPayment(
      { ...evidence[index], repeated: repeated.has(index) }, candidates(transactions[index].bookedAt), thresholds,
    ),
  };
}

async function runAdvanced(db: Prisma.TransactionClient, environment: AppEnvironment, range?: ReturnType<typeof statementMonth>, accountId?: string) {
  const { transactions, apartments, setting, evidence, now, suggestion } = await prepareAdvanced(db, environment, range, accountId);
  let count = 0;
  for (const [index, row] of transactions.entries()) {
    if (row.identification || row.returns.length || row.wrongTransferAt || row.bookedAt > now) continue;
    const result = suggestion(index);
    if (result.status !== "automatic" || !result.apartmentId) continue;
    const apartment = apartments.find(({ id }) => id === result.apartmentId)!;
    const month = evidence[index].months[0];
    const capacities = apartment.obligations.map((obligation) => {
      const payments = allocationPayments(obligation.reconciliations, now);
      const dates = [row.bookedAt, ...payments.map(({ bookedAt }) => bookedAt).filter((bookedAt) => bookedAt >= row.bookedAt)];
      const capacity = dates.map((date) => obligationBalance(obligation.amountMinor, payments.filter(({ bookedAt }) => bookedAt <= date)).remaining)
        .reduce((minimum, remaining) => remaining < minimum ? remaining : minimum, row.amountMinor);
      return { id: obligation.id, periodStart: obligation.periodStart, capacity };
    });
    const explanation = result.candidates[0].explanations.join(", ");
    await db.paymentIdentification.create({ data: { transactionId: row.id, environment, apartmentId: apartment.id, score: result.score, explanation } });
    for (const item of distributePayment(row.amountMinor, capacities, month, setting?.newestFirst ?? false)) {
      const link = await db.reconciliation.create({ data: {
        environment, apartmentId: apartment.id, transactionId: row.id, obligationId: item.id,
        createdAt: await beforePenaltyAllocation(db, environment, item.id), amountMinor: item.amountMinor, effectiveAt: row.bookedAt, score: result.score, explanation,
      } });
      apartment.obligations.find(({ id }) => id === item.id)!.reconciliations.push({ ...link, releases: [] });
    }
    count++;
  }
  return count;
}

export async function manageIbanRule(environment: AppEnvironment, actorId: string, transactionId: string, disableId?: string) {
  if (environment !== "DEMO") throw new ReconciliationError("Regulile IBAN sunt disponibile în DEMO.");
  if (!uuid(disableId ?? transactionId)) throw new ReconciliationError("Alege o regulă sau o încasare validă.");
  return allocationTransaction(environment, actorId, async (db) => {
    if (disableId) {
      const result = await db.apartmentIbanRule.updateMany({ where: { id: disableId, environment, disabledAt: null }, data: { disabledAt: new Date() } });
      if (!result.count) throw new ReconciliationError("Regula nu este activă.");
      await writeAudit(db, actorId, environment, "reconciliation.iban", { ruleId: disableId, state: "disabled" });
      return;
    }
    const row = await db.transaction.findUnique({ where: { id_environment: { id: transactionId, environment } }, include: { identification: true } });
    const key = ibanRuleKey(environment, row?.payerIban ?? null);
    if (!row?.identification || row.identification.score !== null || !key) throw new ReconciliationError("Este necesar un IBAN importat, o confirmare manuală și cheia DEMO.");
    const { apartmentId } = row.identification;
    const at = new Date();
    const assignments = await db.apartmentAssignment.findMany({ where: { environment, apartmentId } });
    const validAt = (at: Date) => assignments.filter(({ validFrom, validTo }) => validFrom <= at && (!validTo || at < validTo));
    const source = validAt(row.bookedAt);
    const target = validAt(at);
    if (assignments.length && (source.length !== 1 || target.length !== 1 || source[0].id !== target[0].id)) {
      throw new ReconciliationError("Locatarul nu este confirmat pentru această încasare.");
    }
    const current = await db.apartmentIbanRule.findFirst({ where: { environment, apartmentId, digest: key.digest, disabledAt: null } });
    if (current) throw new ReconciliationError("Regula este deja activă.");
    const rule = await db.apartmentIbanRule.create({ data: { environment, apartmentId, ...key } });
    await writeAudit(db, actorId, environment, "reconciliation.iban", { ruleId: rule.id, state: "active" });
  }, true);
}


export async function applyImportedAdvances(db: Prisma.TransactionClient, obligationIds: string[], actorId: string) {
  const environment = "DEMO";
  const setting = await db.reconciliationSetting.findUnique({ where: { environment } });
  const obligations = await db.obligation.findMany({
    where: { environment, id: { in: obligationIds } },
    orderBy: [{ periodStart: setting?.newestFirst ? "desc" : "asc" }, { id: "asc" }],
  });
  const now = new Date();
  for (const obligation of obligations) {
    if (obligation.amountMinor <= zero) continue;
    let remaining = obligation.amountMinor;
    const assignments = await db.apartmentAssignment.findMany({ where: { environment, apartmentId: obligation.apartmentId } });
    const targets = assignments.filter(({ validFrom, validTo }) =>
      validFrom <= obligation.periodStart && (!validTo || obligation.periodEnd < validTo));
    if (targets.length !== 1 || assignments.some((item) => item.id !== targets[0].id
      && item.validFrom <= obligation.periodEnd && (!item.validTo || item.validTo > obligation.periodStart))) continue;
    const target = targets[0];
    const credits = await db.transaction.findMany({
      where: { environment, identification: { apartmentId: obligation.apartmentId }, wrongTransferAt: null, amountMinor: { gt: zero }, bookedAt: { lte: now } },
      include: rowRelations, orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
    });
    for (const credit of credits) {
      if (remaining === zero) break;
      const source = assignments.filter(({ validFrom, validTo }) => validFrom <= credit.bookedAt && (!validTo || credit.bookedAt < validTo));
      if (source.length !== 1 || source[0].id !== target.id) continue;
      const available = availableTranches(credit.amountMinor, credit.bookedAt, credit.reconciliations, credit.returns, now)
        .reduce((sum, tranche) => sum + tranche.amountMinor, zero);
      const amountMinor = available < remaining ? available : remaining;
      if (amountMinor <= zero) continue;
      const link = await db.reconciliation.create({ data: {
        environment, transactionId: credit.id, apartmentId: obligation.apartmentId, obligationId: obligation.id, createdAt: await beforePenaltyAllocation(db, environment, obligation.id), amountMinor, effectiveAt: now,
      } });
      await writeAudit(db, actorId, environment, "reconciliation.advance", {
        reconciliationId: link.id, transactionId: credit.id, obligationId: obligation.id, amountMinor: amountMinor.toString(),
      });
      remaining -= amountMinor;
    }
  }
}


export async function identifyPayment(environment: AppEnvironment, transactionId: string, apartmentId: string, actorId: string, reason: string) {
  if (!uuid(transactionId) || !uuid(apartmentId) || !reason.trim() || reason.length > 200) {
    throw new ReconciliationError("Alege apartamentul și completează justificarea.");
  }
  return allocationTransaction(environment, actorId, async (db) => {
    const transaction = await db.transaction.findFirst({
      where: { id: transactionId, environment, amountMinor: { gt: zero }, bookedAt: { lte: new Date() }, statement: visibility(environment) },
      include: { identification: true, returns: true },
    });
    const apartment = await db.apartment.findUnique({ where: { id_environment: { id: apartmentId, environment } } });
    if (!transaction || !apartment || transaction.returns.length || transaction.wrongTransferAt) throw new ReconciliationError("Încasarea sau apartamentul nu este disponibil.");
    if (transaction.identification) throw new ReconciliationError("Încasarea este deja identificată.");
    await db.paymentIdentification.create({ data: { environment, transactionId, apartmentId, explanation: maskIbans(reason.trim()) } });
    await writeAudit(db, actorId, environment, "reconciliation.identified", { transactionId, apartmentId, reason: maskIbans(reason.trim()) });
  });
}
