import "dotenv/config";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { prisma } from "../../src/lib/prisma.ts";
import {
  formatMinorAsRon,
  getDemoDashboardSummary,
} from "../../src/lib/demo-dashboard-data.ts";

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const seedScript = fileURLToPath(new URL("../../prisma/seed-demo.mjs", import.meta.url));

function runSeed() {
  execFileSync(process.execPath, [seedScript], { stdio: "pipe" });
}

beforeAll(() => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL este necesar pentru testele Build 2.");
  }

  runSeed();
  runSeed();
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

    expect(summary.apartmentCount).toBe(20);
    expect(summary.obligationCount).toBe(60);
    expect(summary.periodCount).toBe(3);
    expect(summary.totalObligationMinor).toBe(600000n);
    expect(summary.obligationsByPeriod).toHaveLength(3);
    expect(summary.obligationsByPeriod.every((period) => period.count === 20)).toBe(true);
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
