import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

const environment = "DEMO";
const day = (base, offset) => new Date(+base + offset * 86_400_000);
let prisma, service, finance, reconciliation, audit, renderReportPdf, loadReport;
let actor, cashier, apartment, obligation, second, prefix, today, policy, account, anotherAccount, statement, credit, secondCredit;

beforeAll(async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  ({ prisma } = await import("../../src/lib/prisma"));
  service = await import("../../src/lib/finances/settings");
  finance = await import("../../src/lib/finances/data");
  reconciliation = await import("../../src/lib/reconciliation/store");
  audit = await import("../../src/lib/audit");
  ({ loadReport } = await import("../../src/lib/reports/data"));
  ({ renderReportPdf } = await import("../../src/lib/reports/pdf"));
  const { civilDay } = await import("../../src/lib/finances/penalties");
  today = new Date(civilDay(new Date()));
  prefix = "T94-" + randomUUID();
  const userWithRole = async code => {
    const user = await prisma.user.create({ data: { displayName: `Autor sintetic ${code}`, email: `${code}-${prefix}@example.invalid` } });
    const role = await prisma.role.findUniqueOrThrow({ where: { code } });
    await prisma.userRole.create({ data: { environment, userId: user.id, roleId: role.id } });
    return user;
  };
  actor = await userWithRole("administrator");
  cashier = await userWithRole("casier");
  apartment = await prisma.apartment.create({ data: { environment, label: prefix } });
  const data = { environment, apartmentId: apartment.id, amountMinor: 20000n,
    periodStart: new Date("2094-03-01"), periodEnd: new Date("2094-03-31"), dueAt: day(today, -4) };
  obligation = await prisma.obligation.create({ data });
  second = await prisma.obligation.create({ data: { ...data, periodStart: new Date("2094-04-01"), periodEnd: new Date("2094-04-30") } });
  policy = await prisma.penaltyPolicyVersion.create({ data: {
    environment, startsOn: day(today, -4), graceDays: 0, dailyBasisPoints: 100, capBasisPoints: 500,
    actorId: actor.id, recordedAt: day(today, -5),
  } });
  const { stage5BankLabel } = await import("../../src/lib/imports/scope.mjs");
  account = await prisma.bankAccount.create({ data: { environment, label: stage5BankLabel } });
  statement = await prisma.statement.create({ data: { environment, bankAccountId: account.id,
    periodStart: new Date("2094-03-01"), periodEnd: new Date("2094-03-31"), openingBalanceMinor: 0n, closingBalanceMinor: 10000n } });
  anotherAccount = await prisma.bankAccount.create({ data: { environment, label: stage5BankLabel } });
  await prisma.statement.create({ data: { environment, bankAccountId: anotherAccount.id,
    periodStart: statement.periodStart, periodEnd: statement.periodEnd, openingBalanceMinor: 0n, closingBalanceMinor: 0n } });
  credit = await prisma.transaction.create({ data: { environment, statementId: statement.id, amountMinor: 10000n, bookedAt: day(today, -4) } });
  secondCredit = await prisma.transaction.create({ data: { environment, statementId: statement.id, amountMinor: 10000n, bookedAt: day(today, -4) } });
  await prisma.statement.update({ where: { id_environment: { id: statement.id, environment } }, data: { closingBalanceMinor: 20000n } });
}, 20000);

afterAll(async () => {
  if (!actor) return;
  const ids = [actor.id, cashier.id];
  await prisma.$transaction(async db => {
    await db.penaltyAdjustment.deleteMany({ where: { actorId: actor.id, reversalId: { not: null } } });
    await db.penaltyAdjustment.deleteMany({ where: { actorId: actor.id } });
    await db.penaltyAssessment.deleteMany({ where: { policyId: policy.id } });
    await db.penaltyPolicyVersion.deleteMany({ where: { actorId: actor.id } });
    await db.allocationRelease.deleteMany({ where: { allocation: { environment, transactionId: { in: [credit.id, secondCredit.id] } } } });
    await db.reconciliation.deleteMany({ where: { environment, transactionId: { in: [credit.id, secondCredit.id] } } });
    await db.paymentIdentification.deleteMany({ where: { environment, transactionId: { in: [credit.id, secondCredit.id] } } });
    await db.transaction.deleteMany({ where: { environment, statementId: statement.id } });
    await db.statement.deleteMany({ where: { environment, bankAccountId: { in: [account.id, anotherAccount.id] } } });
    await db.bankAccount.deleteMany({ where: { environment, id: { in: [account.id, anotherAccount.id] } } });
    await db.obligation.deleteMany({ where: { environment, apartmentId: apartment.id } });
    await db.apartment.deleteMany({ where: { environment, id: apartment.id } });
    await db.authAuditEvent.deleteMany({ where: { actorId: { in: ids } } });
    await db.userRole.deleteMany({ where: { userId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  });
  await prisma.$disconnect();
});

const balance = async (id, reference) => (await finance.getFinances(environment, reference)).balances.find(row => row.id === id);
const adjust = (id, amount, version, target = null) => service.adjustDemoPenalty(actor.id, id, amount, "Probă sintetică", version, target);

it("publică o singură versiune prospectivă confirmată, cu audit și fără acces casier/REAL", async () => {
  const future = { startsOn: day(today, 2), graceDays: 2, dailyBasisPoints: 200, capBasisPoints: 1000 };
  await expect(service.publishDemoPenaltyPolicy(cashier.id, future, true)).rejects.toThrow(/Acces/);
  await expect(service.publishDemoPenaltyPolicy(actor.id, future, false)).rejects.toThrow(/Confirmă/);
  await expect(service.publishDemoPenaltyPolicy(actor.id, { ...future, startsOn: today }, true)).rejects.toThrow(/mâine/);
  const attempts = await Promise.allSettled([1, 2].map(() => service.publishDemoPenaltyPolicy(actor.id, future, true)));
  expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(await prisma.authAuditEvent.count({ where: { actorId: actor.id, action: "penalty.policy.published" } })).toBe(1);
  await expect(prisma.penaltyPolicyVersion.create({ data: { ...future, environment: "REAL", actorId: actor.id, recordedAt: new Date() } })).rejects.toThrow();
});

it("serializează anulările, refuză formularul vechi și protejează perioada închisă", async () => {
  const before = await balance(obligation.id);
  expect(before.penalty.gross).toBe(800n);
  await expect(service.adjustDemoPenalty(cashier.id, obligation.id, 500n, "Probă", before.version, null)).rejects.toThrow(/Acces/);
  const attempts = await Promise.allSettled([1, 2].map(() => adjust(obligation.id, 500n, before.version)));
  expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find(result => result.status === "rejected").reason.message).toMatch(/schimbat/);
  const entry = await prisma.penaltyAdjustment.findFirstOrThrow({ where: { obligationId: obligation.id } });
  expect(entry.rawNumerator.toFixed(0)).toBe("8000000");
  expect((await finance.getFinances(environment)).adjustmentAuthors.size).toBe(0);
  expect((await finance.getFinances(environment, undefined, true)).adjustmentAuthors.get(actor.id)).toBe("Autor sintetic administrator");
  const fixed = await prisma.penaltyAssessment.findFirstOrThrow({ where: { obligationId: obligation.id } });
  expect(fixed).toMatchObject({ dueAt: day(today, -4), firstDay: day(today, -3), capBasisPoints: 500, graceDays: 0 });

  await reconciliation.saveManualReconciliation(environment, credit.id, obligation.id, actor.id);
  const link = await prisma.reconciliation.findFirstOrThrow({ where: { obligationId: obligation.id } });
  expect(link.effectiveAt).toEqual(credit.bookedAt);
  expect(link.createdAt.getTime()).toBeGreaterThan(entry.recordedAt.getTime());
  expect((await balance(obligation.id, day(today, -1))).penalty.gross).toBe(600n);
  let current = await balance(obligation.id);
  expect(current.penalty).toMatchObject({ gross: 800n, waived: 500n, remaining: 300n });
  await expect(adjust(obligation.id, 301n, current.version)).rejects.toThrow(/rămasă/);
  await expect(adjust(obligation.id, 501n, current.version, entry.id)).rejects.toThrow(/corectată/);
  await expect(service.setDemoDueDate(actor.id, obligation.id, day(today, 3), current.version)).rejects.toThrow(/fixată/);
  await adjust(obligation.id, 200n, current.version, entry.id);
  current = await balance(obligation.id);
  expect(current.penalty).toMatchObject({ gross: 800n, waived: 300n, remaining: 500n });
  await reconciliation.cancelReconciliation(environment, link.id, actor.id, 2000n, "Probă eliberare");
  const release = await prisma.allocationRelease.findFirstOrThrow({ where: { allocationId: link.id } });
  expect(release.effectiveAt.getTime()).toBeGreaterThan(entry.recordedAt.getTime());
  expect((await balance(obligation.id, day(today, 2))).penalty).toMatchObject({ gross: 1000n, waived: 300n, remaining: 700n });
  expect(await prisma.authAuditEvent.count({ where: { actorId: actor.id, action: { in: ["penalty.waived", "penalty.corrected"] } } })).toBe(2);
}, 20000);

it("revine atomic dacă auditul eșuează și păstrează calculul ecran/PDF", async () => {
  const before = await balance(second.id);
  const spy = vi.spyOn(audit, "writeAudit").mockRejectedValueOnce(new Error("Probă audit"));
  try {
    await expect(adjust(second.id, 100n, before.version)).rejects.toThrow("Probă audit");
  } finally {
    spy.mockRestore();
  }
  expect(await prisma.penaltyAdjustment.count({ where: { obligationId: second.id } })).toBe(0);
  expect(await prisma.penaltyAssessment.count({ where: { obligationId: second.id } })).toBe(0);
  const reference = new Date();
  const { document } = await loadReport(environment, { kind: "financiar", month: "2094-03" }, "Asociație DEMO", reference);
  expect(document.tables.filter(table => table.title === "Creanțe din obligații")).toHaveLength(1);
  expect(document.tables.find(table => table.title === "Creanțe din obligații").rows).toContainEqual(["Penalitate rămasă", "5,00 RON"]);
  const bankTables = document.tables.filter(table => table.columns[0] === "Sumar bancar");
  expect(bankTables).toHaveLength(2);
  for (const table of bankTables) expect(table.rows).toContainEqual(["Diferență de reconciliere", "0,00 RON"]);
  const pdf = await renderReportPdf(document);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await balance(obligation.id, reference)).penalty.remaining).toBe(500n);
}, 15000);

it("serializează o primă alocare retrodatată cu o anulare pe aceeași obligație", async () => {
  const before = await balance(second.id);
  const attempts = await Promise.allSettled([
    reconciliation.saveManualReconciliation(environment, secondCredit.id, second.id, actor.id),
    adjust(second.id, 300n, before.version),
  ]);
  expect(attempts[0].status).toBe("fulfilled");
  const after = await balance(second.id);
  if (attempts[1].status === "fulfilled") {
    expect(after.penalty).toMatchObject({ gross: 800n, waived: 300n, remaining: 500n });
  } else {
    expect(attempts[1].reason.message).toMatch(/schimbat/);
    expect(after.penalty).toMatchObject({ gross: 400n, waived: 0n, remaining: 400n });
  }
  expect(after.remaining).toBe(10000n);
}, 15000);

it("importă o obligație cu avans în paralel cu o ajustare, fără blocaj reciproc", async () => {
  const { saveImport } = await import("../../src/lib/imports/store");
  const { stage5ApartmentLabel } = await import("../../src/lib/imports/scope.mjs");
  const target = await prisma.apartment.create({ data: { environment, label: stage5ApartmentLabel(19) } });
  const member = await prisma.member.create({ data: { environment, displayName: "Membru sintetic 9.4" } });
  const advance = await prisma.transaction.create({ data: { environment, statementId: statement.id, amountMinor: 2500n, bookedAt: day(today, -4) } });
  try {
    await prisma.apartmentAssignment.create({ data: {
      environment, memberId: member.id, apartmentId: target.id, validFrom: day(today, -5),
    } });
    await prisma.paymentIdentification.create({ data: { environment, apartmentId: target.id, transactionId: advance.id } });
    const before = await balance(obligation.id);
    const period = "2094-06-01";
    await Promise.all([
      saveImport({ name: "proba-94.xlsx", bytes: Buffer.from(prefix), document: {
        kind: "MAINTENANCE", start: period, end: "2094-06-30", rows: [{ apartment: 19, amount: 2500n }],
      } }, actor.id),
      adjust(obligation.id, 50n, before.version),
    ]);
    const link = await prisma.reconciliation.findFirstOrThrow({ where: { environment, transactionId: advance.id } });
    expect(link.amountMinor).toBe(2500n);
    expect(link.effectiveAt.getTime()).toBeGreaterThan(advance.bookedAt.getTime());
    const imported = await prisma.obligation.findUniqueOrThrow({
      where: { id_environment: { environment, id: link.obligationId } },
    });
    expect(imported.apartmentId).toBe(target.id);
    expect(await prisma.authAuditEvent.count({ where: { actorId: actor.id, action: "reconciliation.advance" } })).toBe(1);
  } finally {
    await prisma.reconciliation.deleteMany({ where: { environment, transactionId: advance.id } });
    await prisma.paymentIdentification.deleteMany({ where: { environment, transactionId: advance.id } });
    await prisma.transaction.delete({ where: { id_environment: { id: advance.id, environment } } });
    await prisma.obligation.deleteMany({ where: { environment, apartmentId: target.id } });
    await prisma.importDocument.deleteMany({ where: { environment, filename: "proba-94.xlsx" } });
    await prisma.apartmentAssignment.deleteMany({ where: { environment, apartmentId: target.id } });
    await prisma.member.delete({ where: { id_environment: { id: member.id, environment } } });
    await prisma.apartment.delete({ where: { id_environment: { id: target.id, environment } } });
  }
}, 20000);

it("folosește politica DEMO în proiecția membrului autorizat", async () => {
  const { loadMemberPortal } = await import("../../src/lib/portal/data");
  const role = await prisma.role.findUniqueOrThrow({ where: { code: "membru" } });
  const user = await prisma.user.create({ data: { email: `portal-${prefix}@example.invalid` } });
  const member = await prisma.member.create({ data: { environment, displayName: "Membru demonstrativ" } });
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
  const own = await prisma.obligation.create({ data: {
    environment, apartmentId: apartment.id, amountMinor: 10000n, dueAt: day(today, -4),
    periodStart: monthStart, periodEnd: monthEnd,
  } });
  try {
    await prisma.userRole.create({ data: { environment, userId: user.id, roleId: role.id } });
    await prisma.portalMemberLink.create({ data: { environment, memberId: member.id, userId: user.id } });
    await prisma.apartmentAssignment.create({ data: { environment, memberId: member.id, apartmentId: apartment.id, validFrom: monthStart } });
    const portal = await loadMemberPortal(user.id, new Date(+today + 12 * 3_600_000), environment);
    expect(portal.obligations).toMatchObject([{ amountMinor: 10000n, remaining: 10000n,
      penalty: { gross: 400n, waived: 0n, remaining: 400n } }]);
    expect(await loadMemberPortal(user.id, new Date(), "REAL")).toBeNull();
  } finally {
    await prisma.$transaction([
      prisma.portalMemberLink.deleteMany({ where: { userId: user.id } }),
      prisma.apartmentAssignment.deleteMany({ where: { memberId: member.id, environment } }),
      prisma.obligation.delete({ where: { id_environment: { id: own.id, environment } } }),
      prisma.member.delete({ where: { id_environment: { id: member.id, environment } } }),
      prisma.userRole.deleteMany({ where: { userId: user.id } }),
      prisma.user.delete({ where: { id: user.id } }),
    ]);
  }
});
