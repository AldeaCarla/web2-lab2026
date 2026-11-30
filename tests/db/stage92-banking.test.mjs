import { unzipSync, zipSync } from "fflate";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

const session = vi.hoisted(() => ({ actor: null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../src/lib/auth.ts", () => ({
  auth: { api: { getSession: async () => session.actor ? { user: { id: session.actor } } : null } },
}));

let prisma, POST, bankStore, demoStaff, otherDemoStaff, realStaff, member;
const accounts = [];
const users = [];
const suffix = randomUUID();
const archiveCodes = [`T92-CSV-${suffix.slice(0, 8).toUpperCase()}`, `T92-XLSX-${suffix.slice(0, 8).toUpperCase()}`, `T92-REAL-${suffix.slice(0, 8).toUpperCase()}`];
const origin = "http://localhost:3000";

async function user(code, environment) {
  const role = await prisma.role.findUniqueOrThrow({ where: { code } });
  const row = await prisma.user.create({ data: { email: `stage92-${code}-${environment}-${suffix}@p25.test` } });
  users.push(row.id);
  await prisma.userRole.create({ data: { userId: row.id, roleId: role.id, environment } });
  return row.id;
}

beforeAll(async () => {
  const { pool, connectionString } = await createVerifiedTestPool();
  await pool.end();
  process.env.DATABASE_URL = connectionString;
  vi.stubEnv("P25_ENABLE_BANK_IMPORTS", "1");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("BETTER_AUTH_URL", origin);
  ({ prisma } = await import("../../src/lib/prisma"));
  ({ POST } = await import("../../src/app/api/imports/route"));
  bankStore = await import("../../src/lib/imports/bank/store");
  for (const [label, importAccountCode, environment] of [
    ["T9.2 CSV", archiveCodes[0], "DEMO"], ["T9.2 XLSX", archiveCodes[1], "DEMO"], ["T9.2 REAL", archiveCodes[2], "REAL"],
  ]) accounts.push(await prisma.bankAccount.create({ data: { label, importAccountCode, environment } }));
  demoStaff = await user("casier", "DEMO");
  otherDemoStaff = await user("administrator", "DEMO");
  realStaff = await user("casier", "REAL");
  member = await user("membru", "REAL");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (!prisma) return;
  const ids = accounts.map(account => account.id);
  const sources = await prisma.bankImport.findMany({ where: { bankAccountId: { in: ids } }, select: { id: true } });
  const documents = sources.map(row => row.id);
  await prisma.$transaction([
    prisma.bankImportRow.deleteMany({ where: { importId: { in: documents } } }),
    prisma.transaction.deleteMany({ where: { bankAccountId: { in: ids } } }),
    prisma.statement.deleteMany({ where: { bankAccountId: { in: ids } } }),
    prisma.bankImport.deleteMany({ where: { id: { in: documents } } }),
    prisma.importDocument.deleteMany({ where: { id: { in: documents } } }),
    prisma.bankAccount.deleteMany({ where: { id: { in: ids } } }),
    prisma.authAuditEvent.deleteMany({ where: { actorId: { in: users } } }),
    prisma.userRole.deleteMany({ where: { userId: { in: users } } }),
    prisma.user.deleteMany({ where: { id: { in: users } } }),
  ]);
  await prisma.$disconnect();
});

async function upload(name) {
  const input = await readFile(new URL("../../fixtures/demo-stage92/" + name, import.meta.url));
  const format = name.split(".").at(-1);
  if (format === "csv") return { format, name, bytes: Buffer.from(input.toString().replaceAll("P25-DEMO-CSV", archiveCodes[0])) };
  const entries = unzipSync(input);
  for (const key of Object.keys(entries).filter((key) => key.endsWith(".xml"))) {
    entries[key] = Buffer.from(Buffer.from(entries[key]).toString().replaceAll("P25-DEMO-XLSX", archiveCodes[1]));
  }
  return { format, name, bytes: zipSync(entries) };
}
async function send(source, phase = "preview", token, decisions) {
  const body = new FormData();
  body.set("format", source.format);
  body.set("phase", phase);
  body.set("file", new File([source.bytes], source.name));
  if (token) body.set("token", token);
  if (decisions) body.set("decisions", JSON.stringify(decisions));
  const response = await POST(new Request(origin + "/api/imports", {
    method: "POST", headers: { origin, "content-length": String(source.bytes.length + 4096) }, body,
  }));
  return { status: response.status, ...(await response.json()) };
}
async function preview(name) {
  const source = await upload(name);
  const result = await send(source);
  expect(result.status).toBe(200);
  return { source, ...result };
}
async function confirm(name, decisions) {
  const result = await preview(name);
  expect(result.errors).toEqual([]);
  const response = await send(result.source, "confirm", result.token, decisions);
  expect(response).toMatchObject({ status: 201, ok: true });
  return response;
}

it("protejează ruta și păstrează previzualizarea exclusiv în citire", async () => {
  const input = await upload("2026-01.csv");
  for (const actor of [null, realStaff, member]) {
    session.actor = actor;
    expect((await send(input)).status).toBe(403);
  }
  session.actor = demoStaff;
  vi.stubEnv("P25_ENABLE_BANK_IMPORTS", "0");
  expect((await send(input)).status).toBe(403);
  vi.stubEnv("P25_ENABLE_BANK_IMPORTS", "1");
  expect((await send({ ...input, bytes: Buffer.from(input.bytes.toString().replaceAll(archiveCodes[0], archiveCodes[2])) })).status).toBe(400);
  const data = await send(input);
  expect(data).toMatchObject({ status: 200, counts: { identified: 3, new: 3, duplicate: 0, uncertain: 0 }, confirmed: true });
  expect(await prisma.bankImport.count({ where: { bankAccountId: accounts[0].id } })).toBe(0);
  expect(await prisma.authAuditEvent.count({ where: { actorId: demoStaff } })).toBe(0);
  session.actor = realStaff;
  expect((await send(input, "confirm", data.token)).status).toBe(403);
  session.actor = otherDemoStaff;
  expect((await send(input, "confirm", data.token)).status).toBe(409);
  session.actor = demoStaff;
}, 15000);

it("serializează documente identice și documente suprapuse confirmate în paralel", async () => {
  session.actor = demoStaff;
  const january = await preview("2026-01.csv");
  const x = await Promise.all([send(january.source, "confirm", january.token), send(january.source, "confirm", january.token)]);
  expect(x.map(result => result.status).sort()).toEqual([201, 409]);
  expect((await preview("2026-01.csv")).errors).toContain("Document identic deja importat (SHA-256).");

  const existing = await prisma.transaction.findMany({ where: { bankAccountId: accounts[0].id }, orderBy: { bookedAt: "asc" } });
  expect(existing).toHaveLength(3);
  expect(existing[0]).toMatchObject({ payerName: "Plătitor sintetic A", payerIban: expect.stringMatching(/^RO/) });
  expect(existing[2].description).toContain("\n");
  expect((await preview("fara-legatura.csv")).errors.join()).toMatch(/legătură/);
  expect((await preview("consecutiv-contradictoriu.csv")).errors.join()).toMatch(/consecutive/);
  const overlap = await preview("suprapunere.csv");
  expect(overlap.counts).toEqual({ identified: 3, new: 1, duplicate: 0, uncertain: 2 });
  expect((await send(overlap.source, "confirm", overlap.token)).status).toBe(400);
  expect((await send(overlap.source, "confirm", overlap.token, { 3: "new" })).status).toBe(400);

  const february = await preview("2026-02.csv");
  const overlapDecisions = Object.fromEntries(overlap.review.map(row => [row.position, row.candidates[0].id]));
  const concurrent = await Promise.all([
    send(overlap.source, "confirm", overlap.token, overlapDecisions),
    send(february.source, "confirm", february.token),
  ]);
  expect(concurrent.map(result => result.status).sort()).toEqual([201, 409]);
  if (concurrent[0].status === 201) {
    expect(await prisma.statement.findFirst({ where: { bankAccountId: accounts[0].id,
      periodEnd: new Date("2026-02-10") } })).toMatchObject({ openingBalanceSource: "DERIVED", closingBalanceSource: "DECLARED" });
  }
  const other = concurrent[0].status === 201 ? "2026-02.csv" : "suprapunere.csv";
  const refreshed = await preview(other);
  const decisions = Object.fromEntries(refreshed.review.map(row => [row.position, row.candidates[0].id]));
  expect(await send(refreshed.source, "confirm", refreshed.token, decisions)).toMatchObject({ status: 201, confirmed: true });
  expect(await prisma.transaction.count({ where: { bankAccountId: accounts[0].id } })).toBe(5);
  expect(await prisma.transaction.findMany({ where: { id: { in: existing.map(row => row.id) } }, orderBy: { bookedAt: "asc" } })).toEqual(existing);
  expect((await preview("un-ban.csv")).errors.join()).toMatch(/diferență/i);
  expect((await preview("istoric-contradictoriu.csv")).errors.join()).toMatch(/contrazice/);
}, 25000);

it("păstrează multiplicitatea, validează ID-urile și anulează importul dacă auditul eșuează", async () => {
  session.actor = demoStaff;
  expect((await confirm("2026-01.xlsx")).counts.new).toBe(3);
  const same = await prisma.transaction.findMany({ where: { bankAccountId: accounts[1].id, amountMinor: 20000n } });
  expect(same.map(row => row.bankTransactionId).sort()).toEqual(["P25-0001", "P25-0002"]);
  const { bankFingerprint, bankTransactionHash } = await import("../../src/lib/imports/bank/plan");
  const rows = same.map(row => ({ date: row.bookedAt.toISOString().slice(0, 10), amount: row.amountMinor,
    reference: row.reference, bankId: row.bankTransactionId }));
  const context = { environment: "DEMO", accountId: same[0].bankAccountId, format: "xlsx", currency: "RON" };
  expect(bankFingerprint(context.accountId, rows[0])).toEqual(bankFingerprint(context.accountId, rows[1]));
  expect(same.map(row => row.fingerprint)).toEqual(rows.map(row => bankTransactionHash(context, row)));
  expect(same[0].fingerprint).not.toEqual(same[1].fingerprint);
  expect((await preview("id-conflictual.xlsx")).errors.join()).toMatch(/ID bancar existent/);
  const rollback = await upload("suprapunere.xlsx");
  await expect(bankStore.confirmBankImport(rollback, randomUUID(), {}, () => true)).rejects.toMatchObject({ code: "P2003" });
  expect(await prisma.transaction.count({ where: { bankAccountId: accounts[1].id } })).toBe(3);
  expect(await prisma.bankImport.count({ where: { bankAccountId: accounts[1].id } })).toBe(1);
  expect(await prisma.statement.count({ where: { bankAccountId: accounts[1].id } })).toBe(1);
  expect((await confirm("acelasi-inceput.xlsx")).counts).toEqual({ identified: 3, new: 0, duplicate: 3, uncertain: 0 });
  expect(await prisma.statement.count({ where: { bankAccountId: accounts[1].id } })).toBe(1);
  expect((await confirm("suprapunere.xlsx")).counts).toEqual({ identified: 2, new: 1, duplicate: 1, uncertain: 0 });
  expect((await confirm("2026-02.xlsx")).counts).toEqual({ identified: 2, new: 1, duplicate: 1, uncertain: 0 });
  const march = await confirm("2026-03.xlsx");
  expect(march.confirmed).toBe(true);
  const events = await prisma.authAuditEvent.findMany({ where: { actorId: demoStaff, action: "import.banking.confirmed" } });
  expect(events.every(event => event.scope === "DEMO")).toBe(true);
  expect(JSON.stringify(events)).not.toContain("Plătitor");
  expect(JSON.stringify(events)).not.toContain("ZZZZ");
}, 25000);

it("afișează soldul neconfirmat și golurile în rapoarte și PDF", async () => {
  session.actor = demoStaff;
  expect((await confirm("2026-03.csv")).confirmed).toBe(true);
  const identical = await preview("legitime-identice.csv");
  expect(identical.warnings.join()).toContain("goluri");
  expect(identical.counts.uncertain).toBe(1);
  expect((await send(identical.source, "confirm", identical.token, { [identical.review[0].position]: "new" })).status).toBe(201);
  expect(await prisma.transaction.count({ where: { bankAccountId: accounts[0].id, bookedAt: new Date("2026-05-02") } })).toBe(2);
  expect((await confirm("fara-solduri.csv")).confirmed).toBe(false);
  const { loadReport } = await import("../../src/lib/reports/data");
  const { document } = await loadReport("DEMO", { kind: "financiar", month: "toate" }, "DEMO P25");
  expect(document.tables.find(table => table.title === "T9.2 CSV").rows.flat().join()).toContain("Sold neconfirmat");
  expect(document.tables.find(table => table.title === "T9.2 XLSX").rows.flat().join()).toContain("Sold confirmat");
  expect(document.tables.some(table => table.title === "T9.2 REAL")).toBe(false);
  const { renderReportPdf } = await import("../../src/lib/reports/pdf");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(await renderReportPdf(document)) });
  try {
    const pdf = await task.promise;
    const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
    const text = (await Promise.all(pages.map(page => page.getTextContent()))).flatMap(page => page.items.map(item => item.str)).join(" ");
    expect(text).toContain("Sold neconfirmat");
    expect(text).toContain("Proveniența soldului");
    expect(text).not.toContain("T9.2 REAL");
  } finally { await task.destroy(); }
}, 25000);
