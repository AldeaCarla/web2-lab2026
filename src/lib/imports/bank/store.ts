import { lockFinancialEnvironment } from "../../reconciliation/lock";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "../../../generated/prisma/client";
import { writeAudit } from "../../audit";
import { prisma } from "../../prisma";
import { ImportValidationError } from "../parse";
import { importEnvironment, stage5BankLabel } from "../scope.mjs";
import { bankImportsEnabled } from "./activation";
import { bankTransactionHash, planBankImport, type BankDecisions } from "./plan";
import { parseBankStatement } from "./parse";
import type { BankFormat } from "./model";

const environment = importEnvironment;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (value: string) => new Date(value + "T00:00:00Z");
export type BankUpload = { format: BankFormat; name: string; bytes: Buffer };
export class BankPreviewStale extends ImportValidationError {}

async function accountFor(db: Prisma.TransactionClient, code: string) {
  const account = await db.bankAccount.findUnique({
    where: { environment_importAccountCode: { environment, importAccountCode: code } },
    select: { id: true, label: true },
  });
  if (!account || account.label === stage5BankLabel) throw new ImportValidationError("Contul extrasului nu este un cont bancar DEMO configurat pentru formatele P25.");
  return account;
}

async function state(db: Prisma.TransactionClient, accountId: string, sha256: string) {
  const importCount = await db.bankImport.count({ where: { environment, bankAccountId: accountId } });
  const duplicate = await db.importDocument.findUnique({ where: { environment_sha256: { environment, sha256 } }, select: { id: true } });
  const statements = await db.statement.findMany({
    where: { environment, bankAccountId: accountId },
    select: {
      id: true, periodStart: true, periodEnd: true, openingBalanceMinor: true, closingBalanceMinor: true,
      transactions: { select: {
        id: true, bookedAt: true, amountMinor: true, bankTransactionId: true, bankIdNamespace: true, reference: true,
      }, orderBy: { id: "asc" } },
    },
    orderBy: [{ periodStart: "asc" }, { id: "asc" }],
  });
  const coverage = statements.map(s => ({
    id: s.id, start: isoDay(s.periodStart), end: isoDay(s.periodEnd), opening: s.openingBalanceMinor,
    closing: s.closingBalanceMinor,
    rows: s.transactions.map(row => ({ id: row.id, date: isoDay(row.bookedAt), amount: row.amountMinor,
      bankId: row.bankTransactionId, namespace: row.bankIdNamespace, reference: row.reference })),
  }));
  const version = digest(JSON.stringify([accountId, importCount, duplicate?.id ?? null, coverage],
    (_key, value) => typeof value === "bigint" ? String(value) : value));
  return { duplicate, coverage, version };
}

const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

export async function previewBankImport(upload: BankUpload) {
  if (!bankImportsEnabled()) throw new ImportValidationError("Importul bancar sintetic necesită instanța de test autorizată.");
  const document = parseBankStatement(upload.format, upload.bytes);
  const sha256 = digest(upload.bytes);
  return prisma.$transaction(async db => {
    const account = await accountFor(db, document.account);
    const current = await state(db, account.id, sha256);
    const plan = planBankImport(document, current.coverage, {}, account.id);
    if (current.duplicate) plan.errors.push("Document identic deja importat (SHA-256).");
    return { document, account, sha256, version: current.version, plan };
  }, { isolationLevel: "RepeatableRead" });
}

export async function confirmBankImport(upload: BankUpload, actorId: string, decisions: BankDecisions,
  validPreview: (account: string, sha256: string, version: string) => boolean) {
  if (!bankImportsEnabled()) throw new ImportValidationError("Importul bancar sintetic necesită instanța de test autorizată.");
  const document = parseBankStatement(upload.format, upload.bytes);
  const sha256 = digest(upload.bytes);
  try {
    return await prisma.$transaction(async db => {
      await lockFinancialEnvironment(db, environment);
      const account = await accountFor(db, document.account);
      // Prisma qualifies model queries, while this raw row lock follows search_path.
      const schema = new URL(process.env.DATABASE_URL ?? "").searchParams.get("schema") ?? "public";
      await db.$queryRaw`SELECT pg_catalog.set_config('search_path', pg_catalog.quote_ident(${schema}), true)`;
      await db.$queryRaw`SELECT id FROM "BankAccount" WHERE id=${account.id}::uuid AND environment=${environment}::"Environment" FOR UPDATE`;
      const current = await state(db, account.id, sha256);
      if (!validPreview(account.id, sha256, current.version)) throw new BankPreviewStale("Previzualizarea a expirat sau contul s-a schimbat. Previzualizează din nou.");
      if (current.duplicate) throw new ImportValidationError("Document identic deja importat (SHA-256).");
      const plan = planBankImport(document, current.coverage, decisions, account.id);
      if (plan.errors.length) throw new ImportValidationError(plan.errors.join(" "));
      if (plan.counts.uncertain) throw new ImportValidationError("Rezolvă toate duplicatele incerte înainte de confirmare.");

      const { id } = await db.importDocument.create({ data: {
        environment, kind: "BANK_STATEMENT", scope: account.id, filename: upload.name, sha256,
        periodStart: asDate(document.start),
      } });
      await db.bankImport.create({ data: {
        id, environment, bankAccountId: account.id, format: upload.format, currency: document.currency,
        periodEnd: asDate(document.end), openingBalanceMinor: document.opening, closingBalanceMinor: document.closing,
        confirmed: plan.confirmed,
      } });

      const occurrences: Prisma.BankImportRowCreateManyInput[] = [];
      const sourceRows = new Map(plan.rows.map(entry => [entry.row.position, entry]));
      for (const segment of plan.segments) {
        const statement = await db.statement.create({ data: {
          environment, bankAccountId: account.id, bankImportId: id, periodStart: asDate(segment.start),
          periodEnd: asDate(segment.end), openingBalanceMinor: segment.opening, closingBalanceMinor: segment.closing,
          openingBalanceSource: segment.openingSource, closingBalanceSource: segment.closingSource,
        }, select: { id: true } });
        const data = segment.positions.map(position => {
          const { row } = sourceRows.get(position)!;
          return {
            id: randomUUID(), environment, statementId: statement.id, bankAccountId: account.id,
            bookedAt: asDate(row.date), amountMinor: row.amount, description: row.description, reference: row.reference,
            bankTransactionId: row.bankId, bankIdNamespace: row.bankId ? upload.format : null,
            fingerprint: bankTransactionHash({ environment, accountId: account.id, currency: document.currency, format: upload.format }, row), payerName: row.payer, payerIban: row.iban,
          };
        });
        if (data.length) await db.transaction.createMany({ data });
        for (const [index, position] of segment.positions.entries()) occurrences.push({
          importId: id, environment, position, bankAccountId: account.id, statementId: statement.id,
          transactionId: data[index].id, decision: decisions[String(position)] ? "MANUAL_NEW" : "NEW",
        });
      }
      const existingStatements = new Map(current.coverage.flatMap(s => s.rows.map(row => [row.id, s.id] as const)));
      for (const { row, existingId } of plan.rows) {
        if (!existingId) continue;
        occurrences.push({
          importId: id, environment, position: row.position, bankAccountId: account.id, statementId: existingStatements.get(existingId)!,
          transactionId: existingId, decision: decisions[String(row.position)] ? "MANUAL_DUPLICATE" : "STABLE_ID",
        });
      }
      if (occurrences.length !== plan.counts.identified) throw new Error("Importul nu acoperă toate aparițiile.");
      if (occurrences.length) await db.bankImportRow.createMany({ data: occurrences });
      await writeAudit(db, actorId, environment, "import.banking.confirmed", {
        documentId: id, bankAccountId: account.id, format: upload.format, start: document.start, end: document.end,
        ...plan.counts, confirmed: plan.confirmed, segments: plan.segments.length,
        manual: occurrences.filter(row => row.decision.startsWith("MANUAL")).map(row => ({
          position: row.position, transactionId: row.transactionId, decision: row.decision,
        })),
      });
      return { id, counts: plan.counts, confirmed: plan.confirmed };
    }, { isolationLevel: "ReadCommitted", timeout: 20000 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new BankPreviewStale("Un import concurent a modificat datele. Previzualizează din nou.");
    throw error;
  }
}
