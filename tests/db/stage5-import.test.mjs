import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let prisma;
let actorId;
let parseDocument;
let saveImport;
let fixture;
const months = ["Ianuarie", "Februarie", "Martie"];

beforeAll(async () => {
  const verified = await createVerifiedTestPool();
  await verified.pool.end();
  process.env.DATABASE_URL = verified.connectionString;
  ({ prisma } = await import("../../src/lib/prisma.ts"));
  ({ parseDocument } = await import("../../src/lib/imports/parse.ts"));
  const { saveImport: persistImport } = await import("../../src/lib/imports/store.ts");
  actorId = (await prisma.user.create({ data: { email: `stage5-${randomUUID()}@p25.test` } })).id;
  const admin = await prisma.role.findUniqueOrThrow({ where: { code: "administrator" } });
  await prisma.userRole.createMany({ data: ["DEMO", "REAL"].map((environment) => ({ environment, userId: actorId, roleId: admin.id })) });
  saveImport = (upload) => persistImport(upload, actorId);
  const { stage5ApartmentLabel, stage5BankLabel } = await import("../../src/lib/imports/scope.mjs");

  await prisma.apartment.createMany({
    data: Array.from({ length: 19 }, (_, index) => ({
      label: stage5ApartmentLabel(index + 1), environment: "DEMO",
    })),
  });
  await prisma.bankAccount.create({ data: { label: stage5BankLabel, environment: "DEMO" } });
  fixture = async (path) => {
    const name = path.split("/").at(-1);
    const bytes = await readFile(new URL(`../../fixtures/demo-stage5/${path}`, import.meta.url));
    return { name, bytes, document: await parseDocument(name, bytes) };
  };
});

afterAll(async () => {
  if (!prisma) return;
  const bankAccount = { environment: "DEMO", label: "Bloc A · Cont DEMO" };
  const apartment = { environment: "DEMO", label: { startsWith: "Bloc A · Ap." } };
  try {
    await prisma.$transaction([
      prisma.allocationRelease.deleteMany({ where: { allocation: { transaction: { statement: { bankAccount } } } } }),
      prisma.reconciliation.deleteMany({ where: { environment: "DEMO", transaction: { statement: { bankAccount } } } }),
      prisma.paymentIdentification.deleteMany({ where: { environment: "DEMO", transaction: { statement: { bankAccount } } } }),
      prisma.transaction.deleteMany({ where: { environment: "DEMO", statement: { bankAccount } } }),
      prisma.statement.deleteMany({ where: { environment: "DEMO", bankAccount } }),
      prisma.bankAccount.deleteMany({ where: bankAccount }),
      prisma.obligation.deleteMany({ where: { environment: "DEMO", apartment } }),
      prisma.apartment.deleteMany({ where: apartment }),
      prisma.importDocument.deleteMany({ where: { environment: "DEMO", scope: { startsWith: "Bloc A" } } }),
      ...(actorId ? [
        prisma.authAuditEvent.deleteMany({ where: { actorId } }),
        prisma.userRole.deleteMany({ where: { userId: actorId } }),
        prisma.user.delete({ where: { id: actorId } }),
      ] : []),
    ]);
  } finally {
    await prisma.$disconnect();
  }
});

it("face rollback și lasă documentul importabil dacă scrierea obligațiilor eșuează", async () => {
  const list = await fixture("intretinere/Intretinere_Ianuarie_2026.xlsx");
  const { saveImport: persistImport } = await import("../../src/lib/imports/store.ts");
  await expect(persistImport(list, randomUUID())).rejects.toMatchObject({ code: "P2003" });
  expect(await prisma.importDocument.count({ where: { environment: "DEMO", scope: { startsWith: "Bloc A" } } })).toBe(0);
  list.document.rows.at(-1).amount = 2n ** 63n;
  await expect(saveImport(list)).rejects.toThrow();
  expect(await prisma.importDocument.count({ where: { environment: "DEMO", scope: { startsWith: "Bloc A" } } })).toBe(0);
  expect(await prisma.obligation.count({ where: { environment: "DEMO", apartment: { label: { startsWith: "Bloc A · Ap." } } } })).toBe(0);
});

it("confirmă atomic 12 documente și refuză duplicatele concurente", async () => {
  for (const month of months) {
    const list = await fixture(`intretinere/Intretinere_${month}_2026.xlsx`);
    const attempts = await Promise.allSettled([saveImport(list), saveImport(list)]);
    expect(attempts.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    await expect(saveImport({ ...list, bytes: Buffer.concat([list.bytes, Buffer.from(" ")]) })).rejects.toThrow(/deja/);

    await saveImport(await fixture(`extrase-asociatie/Reconciliere_Asociatie_${month}_2026.pdf`));
    for (const prefix of ["Extras_uz_didactic", "Paul_Ionescu"]) {
      await saveImport(await fixture(`extrase-locatari/${prefix}_${month}_2026.pdf`));
    }
  }
  const docs = await prisma.importDocument.findMany({ where: { environment: "DEMO", scope: { startsWith: "Bloc A" } } });
  expect(docs).toHaveLength(12);
  const importAudit = await prisma.authAuditEvent.findMany({ where: { actorId, action: "import.confirmed" } });
  expect(importAudit).toHaveLength(12);
  expect(importAudit.every(({ scope, details }) => scope === "DEMO" && Object.keys(details).sort().join() === "documentId,kind,period")).toBe(true);
  expect(docs.filter((doc) => doc.kind === "RESIDENT" && doc.fileBytes?.length > 0)).toHaveLength(6);
  expect(await prisma.importDocument.count({ where: { environment: "REAL" } })).toBe(0);
  expect(await prisma.obligation.count({ where: { apartment: { label: { startsWith: "Bloc A · Ap." } }, environment: "DEMO" } })).toBe(57);
  const transactions = await prisma.transaction.findMany({
    where: { statement: { bankAccount: { label: "Bloc A · Cont DEMO" } }, environment: "DEMO" },
  });
  expect(transactions).toHaveLength(75);
  expect(transactions.filter((row) => row.amountMinor > 0n).reduce((total, row) => total + row.amountMinor, 0n)).toBe(2811390n);
  const final = await prisma.statement.findFirst({
    where: { bankAccount: { label: "Bloc A · Cont DEMO" }, environment: "DEMO" },
    orderBy: { periodEnd: "desc" },
  });
  expect(final?.closingBalanceMinor).toBe(497000n);
});

it("reconciliază cele 57 de încasări și păstrează sursele Etapei 5", async () => {
  const { runAutomaticReconciliation: automatic, getReconciliationData, saveManualReconciliation: manualSave, cancelReconciliation: cancel } =
    await import("../../src/lib/reconciliation/store");
  const runAutomaticReconciliation = (environment, month) => automatic(environment, actorId, month);
  const saveManualReconciliation = (environment, transactionId, obligationId) => manualSave(environment, transactionId, obligationId, actorId);
  const cancelReconciliation = (environment, id) => cancel(environment, id, actorId, undefined, "Corecție verificată");
  const before = await getReconciliationData("DEMO");
  const sourceFilter = { environment: "DEMO", statement: { bankAccount: { label: "Bloc A · Cont DEMO" } } };
  const original = await prisma.transaction.findMany({ where: sourceFilter, orderBy: { id: "asc" } });
  const documents = await prisma.importDocument.findMany({ orderBy: { id: "asc" } });
  expect(before.rows.filter((row) => row.statement.bankAccount.label === "Bloc A · Cont DEMO" && row.amountMinor > 0n && !row.reconciliation)).toHaveLength(57);

  const transaction = before.rows.find((row) => row.description?.includes("ap. 01 /") && row.statement.periodStart.toISOString().startsWith("2026-01"));
  const obligation = before.obligations.find((row) => row.apartment.label === "Bloc A · Ap. 1" &&
    row.periodStart.toISOString().startsWith("2026-01"));
  await expect(saveManualReconciliation("REAL", transaction.id, obligation.id)).rejects.toThrow();
  await expect(saveManualReconciliation("DEMO", transaction.id, before.obligations.find((row) => row.amountMinor < transaction.amountMinor).id)).rejects.toThrow(/depășește/);
  const attempts = await Promise.allSettled([
    saveManualReconciliation("DEMO", transaction.id, obligation.id),
    saveManualReconciliation("DEMO", transaction.id, obligation.id),
  ]);
  expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
  const manual = await prisma.reconciliation.findFirstOrThrow({ where: { transactionId: transaction.id, environment: "DEMO" } });

  expect(await runAutomaticReconciliation("REAL")).toBe(0);
  expect(await runAutomaticReconciliation("DEMO", "2026-01")).toBe(18);
  expect(await runAutomaticReconciliation("DEMO")).toBe(38);
  expect(await runAutomaticReconciliation("DEMO")).toBe(0);
  const events = await prisma.authAuditEvent.findMany({ where: { actorId, action: "reconciliation.automatic" }, orderBy: { createdAt: "asc" } });
  expect(events.map(({ scope, details }) => [scope, details.count])).toEqual([["DEMO", 18], ["DEMO", 38], ["DEMO", 0]]);
  expect(await prisma.reconciliation.findUnique({ where: { id: manual.id } })).toEqual(manual);
  await expect(cancelReconciliation("REAL", manual.id)).rejects.toThrow();
  await cancelReconciliation("DEMO", manual.id);
  expect(await runAutomaticReconciliation("DEMO", "2026-01")).toBe(0);
  await manualSave("DEMO", transaction.id, obligation.id, actorId, transaction.amountMinor, "Realocare după corecție");
  await expect(cancelReconciliation("DEMO", manual.id)).rejects.toThrow();

  const after = await getReconciliationData("DEMO");
  const relevant = after.rows.filter((row) => row.statement.bankAccount.label === "Bloc A · Cont DEMO");
  const reconciled = relevant.filter((row) => row.reconciliation);
  expect(reconciled).toHaveLength(57);
  expect(reconciled.filter((row) => row.reconciliation.score === 100 && row.reconciliation.explanation)).toHaveLength(56);
  expect(reconciled.reduce((sum, row) => sum + row.amountMinor, 0n)).toBe(2811390n);
  expect(relevant.filter((row) => row.amountMinor > 0n && !row.reconciliation)).toHaveLength(0);
  expect(relevant.filter((row) => row.amountMinor <= 0n)).toHaveLength(18);
  expect(await prisma.transaction.findMany({ where: sourceFilter, orderBy: { id: "asc" } })).toEqual(original);
  expect(await prisma.importDocument.findMany({ orderBy: { id: "asc" } })).toEqual(documents);
});

it("permite asocierea manuală REAL și respinge relațiile între medii la nivelul bazei", async () => {
  const { saveManualReconciliation: manualSave, cancelReconciliation: cancel } = await import("../../src/lib/reconciliation/store");
  const saveManualReconciliation = (environment, transactionId, obligationId) => manualSave(environment, transactionId, obligationId, actorId);
  const cancelReconciliation = (environment, id) => cancel(environment, id, actorId, undefined, "Corecție verificată");
  const environment = "REAL";
  const periodStart = new Date("2026-01-01");
  const periodEnd = new Date("2026-01-31");
  const account = await prisma.bankAccount.create({ data: { environment, label: "Cont test reconciliere REAL" } });
  const apartment = await prisma.apartment.create({ data: { environment, label: "Apartament test reconciliere REAL" } });
  const statement = await prisma.statement.create({ data: { environment, bankAccountId: account.id, periodStart, periodEnd } });
  const transaction = await prisma.transaction.create({
    data: { environment, statementId: statement.id, bookedAt: periodEnd, amountMinor: 3950n },
  });
  const obligation = await prisma.obligation.create({
    data: { environment, apartmentId: apartment.id, periodStart, periodEnd, amountMinor: 3950n },
  });
  try {
    const demoObligation = await prisma.obligation.findFirstOrThrow({ where: { environment: "DEMO" } });
    await expect(prisma.reconciliation.create({
      data: { environment, transactionId: transaction.id, obligationId: demoObligation.id, apartmentId: apartment.id, amountMinor: transaction.amountMinor, effectiveAt: transaction.bookedAt },
    })).rejects.toMatchObject({ code: "P2003" });
    await expect(saveManualReconciliation("DEMO", transaction.id, obligation.id)).rejects.toThrow();
    await saveManualReconciliation(environment, transaction.id, obligation.id);
    const association = await prisma.reconciliation.findFirstOrThrow({ where: { environment, transactionId: transaction.id } });
    await cancelReconciliation(environment, association.id);
    expect(await prisma.allocationRelease.findFirst({ where: { allocationId: association.id } })).toMatchObject({ amountMinor: transaction.amountMinor });
  } finally {
    await prisma.$transaction([
      prisma.allocationRelease.deleteMany({ where: { allocation: { transactionId: transaction.id, environment } } }),
      prisma.reconciliation.deleteMany({ where: { environment, transactionId: transaction.id } }),
      prisma.paymentIdentification.deleteMany({ where: { environment, transactionId: transaction.id } }),
      prisma.transaction.delete({ where: { id_environment: { id: transaction.id, environment } } }),
      prisma.statement.delete({ where: { id_environment: { id: statement.id, environment } } }),
      prisma.obligation.delete({ where: { id_environment: { id: obligation.id, environment } } }),
      prisma.apartment.delete({ where: { id_environment: { id: apartment.id, environment } } }),
      prisma.bankAccount.delete({ where: { id_environment: { id: account.id, environment } } }),
    ]);
  }
});

it("raportează rulajele DEMO confirmate din extrasele importate", async () => {
  const { loadReport } = await import("../../src/lib/reports/data");
  const association = "Asociația Bloc A";
  const date = new Date("2026-11-28T00:00:00Z");
  const report = (kind, month) => loadReport("DEMO", { kind, month }, association, date);
  const { document: reconciliation } = await report("reconciliere", "toate");
  expect(reconciliation.tables[0].rows).toEqual([
    ["Sold inițial", "5.000,00 RON"],
    ["Încasări", "28.113,90 RON"],
    ["Ieșiri", "28.143,90 RON"],
    ["Sold final din extras", "4.970,00 RON"],
    ["Diferență de reconciliere", "0,00 RON"],
    ["Starea soldului", "Sold confirmat"],
    ["Tranzacții", "75 · 57 încasări · 18 ieșiri"],
    ["Încasări nereconciliate", "0"],
  ]);
  expect(reconciliation.tables[1].rows).toHaveLength(75);
  const { document: finances } = await report("financiar", "toate");
  expect(finances.tables[0].rows).toEqual(reconciliation.tables[0].rows.slice(0, -1));
  expect(finances.tables[1].rows).toContainEqual(["Comisioane bancare", "30,00 RON"]);
  expect(finances.tables[1].rows).toContainEqual(["Total ieșiri", "28.143,90 RON"]);
  const { getDemoDashboardMetrics } = await import("../../src/lib/demo-dashboard-data");
  const dashboard = await getDemoDashboardMetrics("toate", date);
  expect(dashboard.bank).toMatchObject({ credits: 2811390n, debits: 2814390n, closing: 497000n, confirmed: true });
  expect(dashboard.counts[0]).toBe(57);
  // The isolated database can contain unrelated teaching obligations. The Bloc A list remains fully paid.
  const settled = await prisma.obligation.findMany({
    where: { environment: "DEMO", apartment: { label: { startsWith: "Bloc A · Ap." } } },
    include: { reconciliations: { include: { releases: true } } },
  });
  expect(settled.reduce((sum, obligation) => sum + obligation.amountMinor -
    obligation.reconciliations.reduce((paid, allocation) => paid + allocation.amountMinor - allocation.releases.reduce((released, item) => released + item.amountMinor, 0n), 0n), 0n)).toBe(0n);
  const { document: february } = await report("financiar", "2026-02");
  expect(february.tables[0].rows).toContainEqual(["Sold final din extras", "4.980,00 RON"]);
  expect(february.tables[0].rows).toContainEqual(["Tranzacții", "25 · 19 încasări · 6 ieșiri"]);
  const { document: maintenance } = await report("intretinere", "2026-02");
  const blocA = maintenance.tables[0].rows.filter((row) => row[1].startsWith("Bloc A · Ap."));
  expect(blocA).toHaveLength(19);
  for (const [, , owed, paid, remaining, penalty] of blocA) {
    expect(paid).toBe(owed);
    expect(remaining).toBe("0,00 RON");
    expect(penalty).toBe("Necalculată");
  }
});
