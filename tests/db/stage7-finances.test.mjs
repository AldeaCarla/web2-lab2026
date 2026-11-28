import { beforeAll, afterAll, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let prisma;
let saveManualReconciliation;
let cancelReconciliation;
let getFinances;

beforeAll(async () => {
  const verified = await createVerifiedTestPool();
  await verified.pool.end();
  process.env.DATABASE_URL = verified.connectionString;
  ({ prisma } = await import("../../src/lib/prisma.ts"));
  ({ saveManualReconciliation, cancelReconciliation } = await import("../../src/lib/reconciliation/store.ts"));
  ({ getFinances } = await import("../../src/lib/finances/data.ts"));
});

afterAll(async () => { await prisma?.$disconnect(); });

it("permite plăți parțiale succesive și respinge depășirea concurentă a principalului", async () => {
  const environment = "DEMO";
  const day = (n) => new Date(`2026-04-${n}T00:00:00Z`);
  const periodStart = day("01");
  const periodEnd = day("30");
  const { apartment, bank, statement, obligation, partial, firstFinal, alternateFinal } = await prisma.$transaction(async (db) => {
    const apartment = await db.apartment.create({ data: { environment, label: "Apartament test Etapa 7" } });
    const bank = await db.bankAccount.create({ data: { environment, label: "Cont test Etapa 7" } });
    const statement = await db.statement.create({ data: { environment, bankAccountId: bank.id, periodStart, periodEnd } });
    const obligation = await db.obligation.create({
      data: { environment, apartmentId: apartment.id, periodStart, periodEnd, dueAt: day("10"), amountMinor: 10000n },
    });
    const insert = (bookedAt, amountMinor) => db.transaction.create({ data: { environment, statementId: statement.id, bookedAt, amountMinor } });
    const partial = await insert(day("13"), 4000n);
    const firstFinal = await insert(day("15"), 6000n);
    const alternateFinal = await insert(day("16"), 6000n);
    await db.penaltySetting.create({ data: { environment, dailyBasisPoints: 10 } });
    return { apartment, bank, statement, obligation, partial, firstFinal, alternateFinal };
  });
  const balance = async () => (await getFinances(environment, day("20"))).balances.find((row) => row.id === obligation.id);

  try {
    expect(await balance()).toMatchObject({ paid: 0n, remaining: 10000n, status: "Neachitată" });
    expect((await getFinances("REAL")).balances.some((row) => row.id === obligation.id)).toBe(false);
    await expect(saveManualReconciliation("REAL", partial.id, obligation.id)).rejects.toThrow();
    await saveManualReconciliation(environment, partial.id, obligation.id);
    await expect(saveManualReconciliation(environment, partial.id, obligation.id)).rejects.toThrow(/deja/);
    expect(await balance()).toMatchObject({ paid: 4000n, remaining: 6000n, status: "Achitată parțial", penalty: 72n });

    const attempts = await Promise.allSettled([firstFinal, alternateFinal].map(({ id }) => saveManualReconciliation(environment, id, obligation.id)));
    expect(attempts.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(attempts.find(({ status }) => status === "rejected").reason.message).toMatch(/depășește/);

    const final = await prisma.reconciliation.findFirstOrThrow({
      where: { environment, obligationId: obligation.id, transactionId: { in: [firstFinal.id, alternateFinal.id] } },
    });
    expect(await balance()).toMatchObject({
      paid: 10000n, remaining: 0n, status: "Achitată", penalty: final.transactionId === firstFinal.id ? 42n : 48n,
    });
    await cancelReconciliation(environment, final.id);
    expect(await balance()).toMatchObject({ paid: 4000n, remaining: 6000n, status: "Achitată parțial", penalty: 72n });
  } finally {
    await prisma.$transaction([
      prisma.reconciliation.deleteMany({ where: { environment, obligationId: obligation.id } }),
      prisma.transaction.deleteMany({ where: { environment, statementId: statement.id } }),
      prisma.statement.deleteMany({ where: { environment, id: statement.id } }),
      prisma.bankAccount.deleteMany({ where: { environment, id: bank.id } }),
      prisma.obligation.deleteMany({ where: { environment, id: obligation.id } }),
      prisma.apartment.deleteMany({ where: { environment, id: apartment.id } }),
      prisma.penaltySetting.deleteMany({ where: { environment } }),
    ]);
  }
});
