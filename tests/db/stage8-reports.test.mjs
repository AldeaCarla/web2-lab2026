import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createVerifiedTestPool } from "./test-database.mjs";

vi.mock("next/navigation", async (original) => ({
  ...await original(),
  useRouter: () => ({ replace() {}, refresh() {} }),
}));

const session = vi.hoisted(() => ({ userId: null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../src/lib/auth.ts", () => ({
  auth: { api: { getSession: async () => session.userId ? { user: { id: session.userId } } : null } },
}));

let prisma;
let demoDownload;
let realDownload;
let ReportsScreen;
const users = [];
const statements = [];
const banks = [];
const apartments = [];
const suffix = randomUUID();
const month = "2078-02";
const start = new Date(month + "-01T00:00:00Z");
const end = new Date(month + "-28T00:00:00Z");

beforeAll(async () => {
  const verified = await createVerifiedTestPool();
  await verified.pool.end();
  process.env.DATABASE_URL = verified.connectionString;
  vi.stubEnv("P25_REAL_ASSOCIATION_NAME", "Asociația Ștefan");
  ({ prisma } = await import("../../src/lib/prisma.ts"));
  ({ GET: demoDownload } = await import("../../src/app/api/reports/demo/route.ts"));
  ({ GET: realDownload } = await import("../../src/app/api/reports/real/route.ts"));
  ({ ReportsScreen } = await import("../../src/app/rapoarte/screen.tsx"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (!prisma) return;
  await prisma.transaction.deleteMany({ where: { statementId: { in: statements } } });
  await prisma.statement.deleteMany({ where: { id: { in: statements } } });
  await prisma.bankAccount.deleteMany({ where: { id: { in: banks } } });
  await prisma.obligation.deleteMany({ where: { apartmentId: { in: apartments } } });
  await prisma.apartment.deleteMany({ where: { id: { in: apartments } } });
  await prisma.userRole.deleteMany({ where: { userId: { in: users } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

async function staff(environment, code) {
  const role = await prisma.role.findUniqueOrThrow({ where: { code } });
  const user = await prisma.user.create({
    data: { email: `stage8-${environment}-${code}-${suffix}@p25.test`, displayName: "Test Etapa 8" },
  });
  users.push(user.id);
  await prisma.userRole.create({ data: { environment, roleId: role.id, userId: user.id } });
  return user.id;
}

async function account(environment, label, description, credit, debit) {
  const bank = await prisma.bankAccount.create({ data: { environment, label } });
  banks.push(bank.id);
  const statement = await prisma.statement.create({
    data: {
      environment, bankAccountId: bank.id, periodStart: start, periodEnd: end,
      openingBalanceMinor: 500000n, closingBalanceMinor: 500000n + credit - debit,
    },
  });
  statements.push(statement.id);
  await prisma.transaction.createMany({
    data: [
      { environment, statementId: statement.id, bookedAt: start, amountMinor: credit, description },
      { environment, statementId: statement.id, bookedAt: end, amountMinor: -debit, description: "Comision bancar simulat" },
    ],
  });
}

async function pdfText(response) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(await response.arrayBuffer()), stopAtErrors: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.map((item) => item.str).join(" "));
    }
    return pages.join(" ").replace(/\s+/g, " ");
  } finally {
    await task.destroy();
  }
}

it("verifică rolurile și mediul pe server și păstrează aceleași date în ecran și PDF", async () => {
  const demo = await staff("DEMO", "casier");
  const real = await staff("REAL", "administrator");
  const member = await staff("REAL", "membru");
  for (const [environment, label] of [["DEMO", "Apartament demonstrativ"], ["REAL", "Apartament real izolat"]]) {
    const apartment = await prisma.apartment.create({ data: { environment, label } });
    apartments.push(apartment.id);
    await prisma.obligation.create({ data: {
      environment, apartmentId: apartment.id, periodStart: start, periodEnd: end, amountMinor: 12500n,
    } });
  }
  await account("REAL", "Cont real izolat", "Încasare reală izolată", 23700n, 2000n);
  await account("REAL", "Al doilea cont real", "Încasare în al doilea cont", 6100n, 100n);

  const query = { raport: "reconciliere", luna: month };
  const request = new Request("http://localhost:3000/api/reports/demo?" + new URLSearchParams(query));
  expect((await demoDownload(request)).status).toBe(403);
  session.userId = member;
  expect((await realDownload(request)).status).toBe(403);

  async function compare(environment, download, kind, included, excluded) {
    const params = { ...query, raport: kind };
    const response = await download(new Request("http://localhost:3000/api/reports?" + new URLSearchParams(params)));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const html = renderToStaticMarkup(await ReportsScreen({ environment, searchParams: Promise.resolve(params) })).replace(/\s+/g, " ");
    const pdf = await pdfText(response);
    for (const view of [html, pdf]) {
      for (const value of included) expect(view).toContain(value);
      for (const value of excluded) expect(view).not.toContain(value);
    }
  }

  session.userId = demo;
  expect((await realDownload(request)).status).toBe(403);
  await compare("DEMO", demoDownload, "intretinere",
    ["Asociația Bloc A", "DATE FICTIVE", "Apartament demonstrativ", "125,00 RON", "Necalculată"],
    ["Apartament real izolat"]);

  session.userId = real;
  expect((await demoDownload(request)).status).toBe(403);
  await compare("REAL", realDownload, "intretinere",
    ["Asociația Ștefan", "Apartament real izolat", "125,00 RON", "Necalculată"],
    ["Apartament demonstrativ", "DATE FICTIVE"]);
  await compare("REAL", realDownload, "reconciliere",
    ["Încasare reală izolată", "237,00 RON", "5.217,00 RON", "Diferență de reconciliere", "Sold confirmat",
      "Nereconciliată", "Al doilea cont real", "5.060,00 RON"],
    ["DATE FICTIVE"]);
  await compare("REAL", realDownload, "financiar",
    ["Necategorizate", "Total ieșiri", "237,00 RON", "20,00 RON", "5.217,00 RON"],
    ["Comisioane bancare", "DATE FICTIVE"]);
  const unavailable = new Request("http://localhost:3000/api/reports/real?raport=financiar&luna=2078-03");
  expect((await realDownload(unavailable)).status).toBe(400);
}, 15000);
