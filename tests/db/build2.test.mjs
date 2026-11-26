import "dotenv/config";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let pool;
let prisma;
let formatMinorAsRon;
let getDemoDashboardSummary;
const seedScript = fileURLToPath(new URL("../../prisma/seed-demo.mjs", import.meta.url));

function runSeed(connectionString) {
  execFileSync(process.execPath, [seedScript], {
    stdio: "pipe",
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      P25_TEST_DATABASE_URL: connectionString,
      P25_TEST_MODE: "1",
    },
  });
}

beforeAll(async () => {
  const verified = await createVerifiedTestPool();
  pool = verified.pool;
  process.env.DATABASE_URL = verified.connectionString;
  process.env.P25_TEST_DATABASE_URL = verified.connectionString;
  process.env.P25_TEST_MODE = "1";

  ({ prisma } = await import("../../src/lib/prisma.ts"));
  ({ formatMinorAsRon, getDemoDashboardSummary } = await import(
    "../../src/lib/demo-dashboard-data.ts"
  ));

  runSeed(verified.connectionString);
  runSeed(verified.connectionString);
});

afterAll(async () => {
  await pool.end();
  await prisma.$disconnect();
});

describe("datele demonstrative Build 2", () => {
  it("creează exact 20 de apartamente și 60 de obligații pentru trei luni", async () => {
    const result = await pool.query(
      `WITH seed_apartments AS (
         SELECT id FROM "Apartment"
         WHERE environment = 'DEMO' AND label LIKE 'B2-DEMO-APT-%'
       ), seed_obligations AS (
         SELECT o.* FROM "Obligation" o
         JOIN seed_apartments a ON a.id = o."apartmentId"
         WHERE o.environment = 'DEMO'
       ), monthly AS (
         SELECT "periodStart", count(*)::int AS count
         FROM seed_obligations GROUP BY "periodStart"
       )
       SELECT (SELECT count(*)::int FROM seed_apartments) AS apartments,
              (SELECT count(*)::int FROM seed_obligations) AS obligations,
              (SELECT count(*)::int FROM monthly) AS periods,
              (SELECT min(count) FROM monthly) AS min_monthly_obligations,
              (SELECT max(count) FROM monthly) AS max_monthly_obligations,
              (SELECT sum("amountMinor")::text FROM seed_obligations) AS total_minor`,
    );

    expect(result.rows[0]).toEqual({
      apartments: 20,
      obligations: 60,
      periods: 3,
      min_monthly_obligations: 20,
      max_monthly_obligations: 20,
      total_minor: "600000",
    });
  });

  it("nu creează rânduri REAL pentru seed-ul DEMO", async () => {
    const result = await pool.query(
      `SELECT count(*)::int AS count
       FROM "Apartment"
       WHERE environment = 'REAL' AND label LIKE 'B2-DEMO-APT-%'`,
    );

    expect(result.rows[0].count).toBe(0);
  });

  it("conectează sumarul dashboard-ului doar la agregatele din DEMO", async () => {
    const summary = await getDemoDashboardSummary();
    const expected = await pool.query(`
      SELECT (SELECT count(*)::int FROM "Apartment" WHERE environment = 'DEMO') AS apartments,
             (SELECT count(*)::int FROM "Obligation" WHERE environment = 'DEMO') AS obligations,
             (SELECT COALESCE(sum("amountMinor"), 0)::text FROM "Obligation" WHERE environment = 'DEMO') AS total_minor,
             (SELECT count(*)::int FROM "Statement" WHERE environment = 'DEMO') AS statements,
             (SELECT count(*)::int FROM "Transaction" WHERE environment = 'DEMO') AS transactions
    `);
    expect(summary.apartmentCount).toBe(expected.rows[0].apartments);
    expect(summary.obligationCount).toBe(expected.rows[0].obligations);
    expect(summary.totalObligationMinor).toBe(BigInt(expected.rows[0].total_minor));
    expect(summary.statementCount).toBe(expected.rows[0].statements);
    expect(summary.transactionCount).toBe(expected.rows[0].transactions);
    expect(summary.obligationsByPeriod.reduce((total, period) => total + period.count, 0)).toBe(summary.obligationCount);
    expect(summary.obligationsByPeriod.reduce((total, period) => total + period.totalMinor, 0n)).toBe(summary.totalObligationMinor);
  });

  it("formatează sume BIGINT fără pierdere de precizie", () => {
    expect(formatMinorAsRon(9007199254740993n)).toBe("90.071.992.547.409,93 RON");
  });

  it("păstrează cele două fișiere fictive și documentația lor fără import", async () => {
    const [csv, json, documentation] = await Promise.all([
      readFile(new URL("../../fixtures/demo-statements/format-a.csv", import.meta.url), "utf8"),
      readFile(new URL("../../fixtures/demo-statements/format-b.json", import.meta.url), "utf8"),
      readFile(new URL("../../docs/demo/STATEMENT-FORMATS.md", import.meta.url), "utf8"),
    ]);

    expect(csv).toContain("DEMO");
    expect(json).toContain('"DEMO"');
    expect(documentation).toContain("fictive");
    expect(documentation).toContain("RON");
    expect(documentation).toContain("Nu sunt încărcate, citite sau importate de dashboard.");
  });
});
