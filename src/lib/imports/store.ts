import { applyImportedAdvances } from "../reconciliation/store";
import { lockFinancialEnvironment } from "../reconciliation/lock";
import { writeAudit } from "../audit";
import { createHash } from "node:crypto";
import { prisma } from "../prisma";
import { ImportValidationError, type ImportDocument } from "./parse";
import { importEnvironment, stage5ApartmentLabel, stage5BankLabel } from "./scope.mjs";

type Upload = { name: string; bytes: Buffer; document: ImportDocument };
const duplicateMessage = "Acest document sau o versiune pentru aceeași perioadă a fost deja importat.";

export function importIdentity({ bytes, document }: Upload) {
  const scope = document.kind === "RESIDENT" ? stage5ApartmentLabel(document.apartment) :
    document.kind === "ASSOCIATION" ? stage5BankLabel : "Bloc A";
  return {
    environment: importEnvironment,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    kind: document.kind,
    scope,
    periodStart: new Date(document.start),
  };
}

type ImportReader = Pick<typeof prisma, "apartment" | "bankAccount" | "importDocument">;

export async function validateImport(upload: Upload, db: ImportReader = prisma) {
  const { document } = upload;
  const { sha256, kind, scope, periodStart } = importIdentity(upload);
  const duplicate = await db.importDocument.findFirst({
    where: { environment: importEnvironment, OR: [{ sha256 }, { kind, scope, periodStart }] },
    select: { id: true },
  });
  if (duplicate) throw new ImportValidationError(duplicateMessage);

  if (document.kind === "ASSOCIATION") {
    const accounts = await db.bankAccount.findMany({ where: { environment: importEnvironment, label: stage5BankLabel } });
    if (accounts.length !== 1) throw new ImportValidationError("Contul Blocului A trebuie pregătit în baza DEMO a Etapei 5.");
    return { bankAccountId: accounts[0].id };
  }

  const labels = document.kind === "MAINTENANCE"
    ? document.rows.map((row) => stage5ApartmentLabel(row.apartment))
    : [stage5ApartmentLabel(document.apartment)];
  const apartments = await db.apartment.findMany({ where: { environment: importEnvironment, label: { in: labels } } });
  if (apartments.length !== labels.length || new Set(apartments.map((row) => row.label)).size !== labels.length) {
    throw new ImportValidationError("Apartamentele Blocului A trebuie pregătite în baza DEMO a Etapei 5.");
  }
  return { apartments: new Map(apartments.map((row) => [row.label, row.id])) };
}

export async function saveImport(upload: Upload, actorId: string) {
  const { document, name, bytes } = upload;
  const identity = importIdentity(upload);
  try {
    await prisma.$transaction(async (tx) => {
      await lockFinancialEnvironment(tx, importEnvironment);
      const { bankAccountId, apartments } = await validateImport(upload, tx);
      const imported = await tx.importDocument.create({
        data: { ...identity, filename: name, fileBytes: document.kind === "RESIDENT" ? new Uint8Array(bytes) : null },
      });

      const periodEnd = new Date(document.end);
      if (document.kind === "MAINTENANCE" && apartments) {
        const created = await tx.obligation.createManyAndReturn({
          data: document.rows.map((row) => ({
            environment: importEnvironment,
            apartmentId: apartments.get(stage5ApartmentLabel(row.apartment))!,
            periodStart: identity.periodStart,
            periodEnd,
            amountMinor: row.amount,
          })),
          select: { id: true },
        });
        await applyImportedAdvances(tx, created.map(({ id }) => id), actorId);
      }
      if (document.kind === "ASSOCIATION" && bankAccountId) {
        const statement = await tx.statement.create({
          data: {
            environment: importEnvironment,
            bankAccountId,
            periodStart: identity.periodStart,
            periodEnd,
            openingBalanceMinor: document.opening,
            closingBalanceMinor: document.closing,
          },
        });
        await tx.transaction.createMany({
          data: document.rows.map((row) => ({
            environment: importEnvironment,
            statementId: statement.id,
            bookedAt: new Date(row.date),
            description: row.description,
            amountMinor: row.amount,
          })),
        });
      }
      await writeAudit(tx, actorId, importEnvironment, "import.confirmed", {
        documentId: imported.id, kind: document.kind, period: document.start.slice(0, 7),
      });
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      throw new ImportValidationError(duplicateMessage);
    }
    throw error;
  }
}
