import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let prisma;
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
  ({ saveImport } = await import("../../src/lib/imports/store.ts"));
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
      prisma.transaction.deleteMany({ where: { environment: "DEMO", statement: { bankAccount } } }),
      prisma.statement.deleteMany({ where: { environment: "DEMO", bankAccount } }),
      prisma.bankAccount.deleteMany({ where: bankAccount }),
      prisma.obligation.deleteMany({ where: { environment: "DEMO", apartment } }),
      prisma.apartment.deleteMany({ where: apartment }),
      prisma.importDocument.deleteMany({ where: { environment: "DEMO", scope: { startsWith: "Bloc A" } } }),
    ]);
  } finally {
    await prisma.$disconnect();
  }
});

it("face rollback și lasă documentul importabil dacă scrierea obligațiilor eșuează", async () => {
  const list = await fixture("intretinere/Intretinere_Ianuarie_2026.xlsx");
  list.document.rows.at(-1).amount = 2n ** 63n;
  await expect(saveImport(list)).rejects.toThrow();
  expect(await prisma.importDocument.count({ where: { environment: "DEMO" } })).toBe(0);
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
  const docs = await prisma.importDocument.findMany({ where: { environment: "DEMO" } });
  expect(docs).toHaveLength(12);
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
