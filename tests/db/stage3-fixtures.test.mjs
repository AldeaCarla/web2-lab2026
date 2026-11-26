import "dotenv/config";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createVerifiedTestPool } from "./test-database.mjs";

let pool;
let connectionString;
const seedScript = fileURLToPath(new URL("./seed-stage3-fixtures.mjs", import.meta.url));

function seedFixtures() {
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
  connectionString = verified.connectionString;
  seedFixtures();
  seedFixtures();
});

afterAll(async () => {
  await pool?.end();
});

describe("fixture-urile DB suportate de schema curentă", () => {
  it("încarcă apartamente, membri, atriburi istorice și obligații numai în DEMO", async () => {
    const result = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM "Apartment" WHERE environment = 'DEMO' AND label LIKE 'T3-DEMO-APT-%') AS apartments,
        (SELECT count(*)::int FROM "Member" WHERE environment = 'DEMO' AND "displayName" LIKE 'T3-DEMO-MEMBER-%') AS members,
        (SELECT count(*)::int FROM "ApartmentAssignment" a JOIN "Apartment" p ON p.id = a."apartmentId" AND p.environment = a.environment WHERE a.environment = 'DEMO' AND p.label LIKE 'T3-DEMO-APT-%') AS assignments,
        (SELECT count(*)::int FROM "Obligation" o JOIN "Apartment" p ON p.id = o."apartmentId" AND p.environment = o.environment WHERE o.environment = 'DEMO' AND p.label LIKE 'T3-DEMO-APT-%') AS obligations,
        (SELECT count(*)::int FROM "Apartment" WHERE environment = 'REAL' AND label LIKE 'T3-DEMO-%') AS real_apartments,
        (SELECT count(*)::int FROM "Member" WHERE environment = 'REAL' AND "displayName" LIKE 'T3-DEMO-%') AS real_members
    `);

    expect(result.rows[0]).toEqual({
      apartments: 3,
      members: 4,
      assignments: 4,
      obligations: 9,
      real_apartments: 0,
      real_members: 0,
    });
  });

  it("păstrează extrasele și tranzacțiile fictive ca valori BIGINT fără a le atribui sens de debit/credit", async () => {
    const result = await pool.query(`
      SELECT count(DISTINCT s.id)::int AS statements,
             count(t.id)::int AS transactions,
             min(t."amountMinor")::text AS smallest_minor,
             max(t."amountMinor")::text AS largest_minor,
             bool_and(t.environment = 'DEMO' AND s.environment = 'DEMO') AS demo_only,
             pg_typeof(min(t."amountMinor"))::text AS amount_type
      FROM "Statement" s
      JOIN "Transaction" t ON t."statementId" = s.id AND t.environment = s.environment
      WHERE s.environment = 'DEMO' AND s.id = $1
    `, ["f3000000-0000-5000-8000-000000000001"]);

    expect(result.rows[0]).toEqual({
      statements: 1,
      transactions: 7,
      smallest_minor: "4500",
      largest_minor: "25000",
      demo_only: true,
      amount_type: "bigint",
    });
  });
});
