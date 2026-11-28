import { apartments, payments } from "../../fixtures/demo-stage93/matching.mjs";
import { randomBytes, randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

it("păstrează istoricul, serializează returnările și le separă de cheltuieli", async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  const { prisma } = await import("../../src/lib/prisma");
  const { saveManualReconciliation, cancelReconciliation, saveReturn, markPendingReturn } = await import("../../src/lib/reconciliation/store");
  const { loadReport } = await import("../../src/lib/reports/data");
  const { allocationPayments } = await import("../../src/lib/reconciliation/allocation-history");
  const day = (date) => new Date("2026-01-" + date + "T00:00:00Z");
  const environment = "REAL";
  const label = "T93-" + randomUUID();
  const fixture = await prisma.$transaction(async (db) => {
    const actor = await db.user.create({ data: { email: label + "@p25.test" } });
    const role = await db.role.findUniqueOrThrow({ where: { code: "casier" } });
    await db.userRole.create({ data: { environment, userId: actor.id, roleId: role.id } });
    const apartment = await db.apartment.create({ data: { environment, label } });
    const account = await db.bankAccount.create({ data: { environment, label } });
    const statement = await db.statement.create({ data: {
      environment, bankAccountId: account.id, periodStart: day("01"), periodEnd: day("31"),
      openingBalanceMinor: 0n, closingBalanceMinor: 3000n,
    } });
    const create = (date, amountMinor) => db.transaction.create({
      data: { environment, statementId: statement.id, bookedAt: day(date), amountMinor },
    });
    const credit = await create("04", 10000n);
    const debitA = await create("08", -4000n);
    const debitB = await create("09", -3000n);
    const obligation = await db.obligation.create({ data: {
      environment, apartmentId: apartment.id, periodStart: day("01"), periodEnd: day("31"), amountMinor: 8000n,
    } });
    return { actor, apartment, account, statement, credit, debitA, debitB, obligation };
  });
  const { actor, apartment, account, statement, credit, debitA, debitB, obligation } = fixture;
  try {
    await expect(saveManualReconciliation("DEMO", credit.id, obligation.id, actor.id, 8000n, "Probă")).rejects.toThrow(/Acces/);
    await saveManualReconciliation(environment, credit.id, obligation.id, actor.id, 8000n, "Confirmare inițială");
    const original = await prisma.reconciliation.findFirstOrThrow({ where: { transactionId: credit.id, environment } });
    expect(original.effectiveAt).toEqual(credit.bookedAt);
    await expect(saveReturn(environment, credit.id, debitA.id, actor.id, "Returnare prematură")).rejects.toThrow(/disponibilul/);
    await markPendingReturn(environment, debitB.id, actor.id, "Debit identificat pentru verificare");
    const pending = await loadReport(environment, { kind: "financiar", month: "2026-01" }, label);
    expect(pending.document.tables.find((table) => table.title === "Ieșiri pe categorii · " + label).rows)
      .toContainEqual(["Returnări neasociate", "30,00 RON"]);
    await cancelReconciliation(environment, original.id, actor.id, 5000n, "Eliberare pentru retur");
    const attempts = await Promise.allSettled([1, 2].map(() => saveReturn(environment, credit.id, debitA.id, actor.id, "Retur parțial")));
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    await saveReturn(environment, credit.id, debitB.id, actor.id, "Al doilea retur parțial");
    const returns = await prisma.bankReturn.findMany({ where: { creditId: credit.id, environment } });
    const history = await prisma.reconciliation.findUniqueOrThrow({ where: { id: original.id }, include: { releases: true } });
    expect(returns).toHaveLength(2);
    expect(returns.every(({ effectiveAt }) => effectiveAt.getTime() === history.releases[0].effectiveAt.getTime())).toBe(true);
    expect(allocationPayments([history], day("09"))).toEqual([{ amountMinor: 8000n, bookedAt: day("04") }]);
    expect(allocationPayments([history], new Date()).reduce((sum, row) => sum + row.amountMinor, 0n)).toBe(3000n);
    const { document } = await loadReport(environment, { kind: "financiar", month: "2026-01" }, label);
    const bank = document.tables.find((table) => table.title === label);
    expect(bank.rows).toContainEqual(["Sold final din extras", "30,00 RON"]);
    expect(bank.rows).toContainEqual(["Diferență de reconciliere", "0,00 RON"]);
    expect(document.tables.find((table) => table.title === "Ieșiri pe categorii · " + label).rows)
      .toContainEqual(["Returnări asociate", "70,00 RON"]);
    expect(await prisma.authAuditEvent.count({ where: { actorId: actor.id, action: "reconciliation.return" } })).toBe(2);
    expect(await prisma.transaction.findFirst({ where: { id: credit.id, environment } })).toMatchObject({ wrongTransferAt: null });
    const wrong = await prisma.transaction.create({ data: {
      environment, statementId: statement.id, bookedAt: day("10"), amountMinor: 5000n,
    } });
    const wrongDebit = await prisma.transaction.create({ data: {
      environment, statementId: statement.id, bookedAt: day("11"), amountMinor: -2000n,
    } });
    await saveReturn(environment, wrong.id, wrongDebit.id, actor.id, "Retur parțial al unui transfer greșit");
    expect(await prisma.transaction.findFirst({ where: { id: wrong.id, environment }, include: { identification: true } }))
      .toMatchObject({ wrongTransferAt: expect.any(Date), identification: null });
    await expect(saveManualReconciliation(environment, wrong.id, obligation.id, actor.id, 1000n, "Nu este un avans"))
      .rejects.toThrow(/încasare/);
  } finally {
    await prisma.$transaction([
      prisma.bankReturn.deleteMany({ where: { environment, credit: { statementId: statement.id } } }),
      prisma.allocationRelease.deleteMany({ where: { allocation: { environment, transactionId: credit.id } } }),
      prisma.reconciliation.deleteMany({ where: { environment, transactionId: credit.id } }),
      prisma.paymentIdentification.deleteMany({ where: { environment, transactionId: credit.id } }),
      prisma.transaction.deleteMany({ where: { environment, statementId: statement.id } }),
      prisma.statement.delete({ where: { id_environment: { id: statement.id, environment } } }),
      prisma.bankAccount.delete({ where: { id_environment: { id: account.id, environment } } }),
      prisma.obligation.delete({ where: { id_environment: { id: obligation.id, environment } } }),
      prisma.apartment.delete({ where: { id_environment: { id: apartment.id, environment } } }),
      prisma.authAuditEvent.deleteMany({ where: { actorId: actor.id } }),
      prisma.userRole.deleteMany({ where: { userId: actor.id } }),
      prisma.user.delete({ where: { id: actor.id } }),
    ]);
    await prisma.$disconnect();
  }
}, 20000);


it("rulează motorul complet pe cele 80 de plăți și păstrează în verificare transferurile repetate", async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  vi.stubEnv("P25_ENABLE_BANK_IMPORTS", "1");
  vi.stubEnv("P25_IBAN_HMAC_DEMO", randomBytes(32).toString("hex"));
  const { prisma } = await import("../../src/lib/prisma");
  const { runAutomaticReconciliation } = await import("../../src/lib/reconciliation/store");
  const { ibanRuleKey } = await import("../../src/lib/reconciliation/iban");
  const environment = "DEMO";
  const suffix = randomUUID().slice(0, 8);
  const label = "T93-Benchmark-" + suffix;
  const actorId = randomUUID(), accountId = randomUUID(), documentId = randomUUID(), statementId = randomUUID();
  const targets = new Map(apartments.map(({ id }) => [id, randomUUID()]));
  const ids = payments.map(() => randomUUID());
  const start = new Date("2026-01-01"), end = new Date("2026-01-31"), bookedAt = new Date("2026-01-15");
  const code = (value) => label + "-" + value;
  const iban = (value) => "RO01P25TEST" + suffix.toUpperCase() + value.padStart(5, "0");
  // A structurally valid synthetic identifier suffices here. This suite tests
  // matching against canonical movements, while the import suite tests parsing.
  try {
    await prisma.$transaction(async (db) => {
      await db.user.create({ data: { id: actorId, email: label + "@p25.test" } });
      const role = await db.role.findUniqueOrThrow({ where: { code: "casier" } });
      await db.userRole.create({ data: { environment, userId: actorId, roleId: role.id } });
      await db.apartment.createMany({ data: apartments.map((item) => ({
        id: targets.get(item.id), environment, code: code(item.code), label: label + " " + item.code,
      })) });
      await db.obligation.createMany({ data: apartments.map((item) => ({
        environment, apartmentId: targets.get(item.id), periodStart: start, periodEnd: end, amountMinor: item.obligations[0].remaining,
      })) });
      await db.apartmentIbanRule.createMany({ data: apartments.slice(0, 10).map((item) => ({
        environment, apartmentId: targets.get(item.id), ...ibanRuleKey(environment, iban(item.id)),
      })) });
      const names = await db.member.createManyAndReturn({ data: apartments.slice(15, 20).map((item) => ({
        environment, displayName: item.names[0],
      })) });
      await db.apartmentAssignment.createMany({ data: names.map((person) => ({
        environment, memberId: person.id, validFrom: start,
        apartmentId: targets.get(apartments.find((item) => item.names[0] === person.displayName).id),
      })) });
      await db.bankAccount.create({ data: { id: accountId, environment, label, importAccountCode: label.toUpperCase() } });
      await db.importDocument.create({ data: {
        id: documentId, environment, kind: "BANK_STATEMENT", scope: accountId, periodStart: start,
        filename: label + ".csv", sha256: randomBytes(32).toString("hex"),
      } });
      await db.bankImport.create({ data: {
        id: documentId, environment, bankAccountId: accountId, format: "csv", currency: "RON", periodEnd: end, confirmed: false,
      } });
      await db.statement.create({ data: {
        id: statementId, environment, bankAccountId: accountId, bankImportId: documentId, periodStart: start, periodEnd: end,
      } });
      await db.transaction.createMany({ data: payments.map(({ evidence }, index) => ({
        id: ids[index], environment, statementId, bookedAt, amountMinor: evidence.amountMinor,
        reference: evidence.codes[0] ? "ap. " + code(evidence.codes[0]) : null,
        payerIban: evidence.ibanApartmentIds[0] ? iban(evidence.ibanApartmentIds[0]) : null,
        payerName: evidence.payerName,
      })) });
    });
    expect(await runAutomaticReconciliation(environment, actorId, "2026-01", accountId)).toBe(64);
    const actual = await prisma.paymentIdentification.findMany({ where: { environment, transactionId: { in: ids } } });
    expect(actual).toHaveLength(64);
    expect(actual.every((row) => {
      const payment = payments[ids.indexOf(row.transactionId)];
      return payment.expected === "automatic" && row.apartmentId === targets.get(payment.apartmentId);
    })).toBe(true);
    expect(await runAutomaticReconciliation(environment, actorId, "2026-01", accountId)).toBe(0);
  } finally {
    const apartmentIds = [...targets.values()];
    const members = await prisma.apartmentAssignment.findMany({ where: { environment, apartmentId: { in: apartmentIds } }, select: { memberId: true } });
    await prisma.$transaction([
      prisma.reconciliation.deleteMany({ where: { environment, transactionId: { in: ids } } }),
      prisma.paymentIdentification.deleteMany({ where: { environment, transactionId: { in: ids } } }),
      prisma.transaction.deleteMany({ where: { environment, id: { in: ids } } }),
      prisma.statement.deleteMany({ where: { id: statementId, environment } }),
      prisma.bankImport.deleteMany({ where: { id: documentId, environment } }),
      prisma.importDocument.deleteMany({ where: { id: documentId, environment } }),
      prisma.bankAccount.deleteMany({ where: { id: accountId, environment } }),
      prisma.apartmentAssignment.deleteMany({ where: { environment, apartmentId: { in: apartmentIds } } }),
      prisma.member.deleteMany({ where: { environment, id: { in: members.map(({ memberId }) => memberId) } } }),
      prisma.apartmentIbanRule.deleteMany({ where: { environment, apartmentId: { in: apartmentIds } } }),
      prisma.obligation.deleteMany({ where: { environment, apartmentId: { in: apartmentIds } } }),
      prisma.apartment.deleteMany({ where: { environment, id: { in: apartmentIds } } }),
      prisma.authAuditEvent.deleteMany({ where: { actorId } }),
      prisma.userRole.deleteMany({ where: { userId: actorId } }),
      prisma.user.deleteMany({ where: { id: actorId } }),
    ]);
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  }
}, 30000);

it("aplică avansul la data curentă numai pentru atribuirea sigură aceluiași locatar", async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  const { prisma } = await import("../../src/lib/prisma");
  const { applyImportedAdvances } = await import("../../src/lib/reconciliation/store");
  const { lockFinancialEnvironment } = await import("../../src/lib/reconciliation/lock");
  const environment = "DEMO";
  const rollback = new Error("Anulează fixture-ul de avans");
  try {
    await expect(prisma.$transaction(async (db) => {
      await lockFinancialEnvironment(db, environment);
      const actor = await db.user.create({ data: { email: "advance-" + randomUUID() + "@p25.test" } });
      const apartment = await db.apartment.create({ data: { environment, label: "T93 avans" } });
      const first = await db.member.create({ data: { environment, displayName: "Locatar sintetic inițial" } });
      const next = await db.member.create({ data: { environment, displayName: "Locatar sintetic ulterior" } });
      await db.apartmentAssignment.createMany({ data: [
        { environment, apartmentId: apartment.id, memberId: first.id, validFrom: new Date("2026-01-01"), validTo: new Date("2026-03-01") },
        { environment, apartmentId: apartment.id, memberId: next.id, validFrom: new Date("2026-03-01") },
      ] });
      const account = await db.bankAccount.create({ data: { environment, label: "T93 avans" } });
      const statement = await db.statement.create({ data: {
        environment, bankAccountId: account.id, periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-01-31"),
      } });
      const credit = await db.transaction.create({ data: {
        environment, statementId: statement.id, bookedAt: new Date("2026-01-15"), amountMinor: 10000n,
      } });
      await db.paymentIdentification.create({ data: { environment, transactionId: credit.id, apartmentId: apartment.id } });
      const obligations = await db.obligation.createManyAndReturn({ data: [
        { periodStart: new Date("2026-02-01"), periodEnd: new Date("2026-02-28") },
        { periodStart: new Date("2026-03-01"), periodEnd: new Date("2026-03-31") },
      ].map((period) => ({ ...period, environment, apartmentId: apartment.id, amountMinor: 6000n })) });
      const before = new Date();
      await applyImportedAdvances(db, obligations.map(({ id }) => id), actor.id);
      const links = await db.reconciliation.findMany({ where: { environment, transactionId: credit.id } });
      expect(links).toHaveLength(1);
      expect(links[0]).toMatchObject({ obligationId: obligations.find(({ periodStart }) => periodStart.getUTCMonth() === 1).id, amountMinor: 6000n });
      expect(links[0].effectiveAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(await db.authAuditEvent.count({ where: { actorId: actor.id, action: "reconciliation.advance" } })).toBe(1);
      throw rollback;
    })).rejects.toBe(rollback);
  } finally {
    await prisma.$disconnect();
  }
}, 15000);
