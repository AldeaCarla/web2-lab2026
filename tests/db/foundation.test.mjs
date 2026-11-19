import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const { Pool } = pg;
const ids = {
  demoApartment: randomUUID(),
  realApartment: randomUUID(),
  demoMember: randomUUID(),
  realMember: randomUUID(),
  demoAccount: randomUUID(),
  realAccount: randomUUID(),
  demoStatement: randomUUID(),
  realStatement: randomUUID(),
  demoTransaction: randomUUID(),
};

let pool;
let fixturesReady = false;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL este necesar pentru testele de integrare PostgreSQL.");
  }

  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(
    `INSERT INTO "Apartment" (id, environment, label) VALUES
      ($1, 'DEMO', 'TEST-DEMO'), ($2, 'REAL', 'TEST-REAL')`,
    [ids.demoApartment, ids.realApartment],
  );
  await pool.query(
    `INSERT INTO "Member" (id, environment, "displayName") VALUES
      ($1, 'DEMO', 'TEST DEMO'), ($2, 'REAL', 'TEST REAL')`,
    [ids.demoMember, ids.realMember],
  );
  await pool.query(
    `INSERT INTO "BankAccount" (id, environment, label) VALUES
      ($1, 'DEMO', 'TEST-DEMO'), ($2, 'REAL', 'TEST-REAL')`,
    [ids.demoAccount, ids.realAccount],
  );
  await pool.query(
    `INSERT INTO "Statement" (id, environment, "bankAccountId", "periodStart", "periodEnd") VALUES
      ($1, 'DEMO', $3, DATE '2026-01-01', DATE '2026-01-31'),
      ($2, 'REAL', $4, DATE '2026-01-01', DATE '2026-01-31')`,
    [ids.demoStatement, ids.realStatement, ids.demoAccount, ids.realAccount],
  );
  await pool.query(
    `INSERT INTO "Transaction" (id, environment, "statementId", "bookedAt", "amountMinor")
     VALUES ($1, 'DEMO', $2, TIMESTAMPTZ '2026-01-15 12:00:00+00', $3)`,
    [ids.demoTransaction, ids.demoStatement, "9007199254740993"],
  );
  fixturesReady = true;
});

afterAll(async () => {
  if (!pool) return;

  if (fixturesReady) {
    await pool.query(`DELETE FROM "Transaction" WHERE id = $1`, [ids.demoTransaction]);
    await pool.query(`DELETE FROM "Statement" WHERE id = ANY($1::uuid[])`, [
      [ids.demoStatement, ids.realStatement],
    ]);
    await pool.query(`DELETE FROM "BankAccount" WHERE id = ANY($1::uuid[])`, [
      [ids.demoAccount, ids.realAccount],
    ]);
    await pool.query(`DELETE FROM "ApartmentAssignment" WHERE "apartmentId" = ANY($1::uuid[])`, [
      [ids.demoApartment, ids.realApartment],
    ]);
    await pool.query(`DELETE FROM "Obligation" WHERE "apartmentId" = ANY($1::uuid[])`, [
      [ids.demoApartment, ids.realApartment],
    ]);
    await pool.query(`DELETE FROM "Apartment" WHERE id = ANY($1::uuid[])`, [
      [ids.demoApartment, ids.realApartment],
    ]);
    await pool.query(`DELETE FROM "Member" WHERE id = ANY($1::uuid[])`, [
      [ids.demoMember, ids.realMember],
    ]);
  }
  await pool.end();
});

async function expectForeignKeyViolation(query, values) {
  try {
    await pool.query(query, values);
    throw new Error("Așteptam respingerea relației de către cheia externă.");
  } catch (error) {
    expect(error.code).toBe("23503");
  }
}

describe("integritatea fundației PostgreSQL P25", () => {
  it("acceptă relații din același mediu și păstrează exact sume BIGINT mari", async () => {
    const assignmentId = randomUUID();
    const obligationId = randomUUID();

    await pool.query(
      `INSERT INTO "ApartmentAssignment" (id, environment, "apartmentId", "memberId", "validFrom")
       VALUES ($1, 'DEMO', $2, $3, DATE '2026-01-01')`,
      [assignmentId, ids.demoApartment, ids.demoMember],
    );
    await pool.query(
      `INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
       VALUES ($1, 'DEMO', $2, DATE '2026-01-01', DATE '2026-01-31', $3)`,
      [obligationId, ids.demoApartment, "9007199254740993"],
    );

    const result = await pool.query(
      `SELECT t."amountMinor"::text AS transaction_amount,
              o."amountMinor"::text AS obligation_amount,
              pg_typeof(t."amountMinor")::text AS money_type
       FROM "Transaction" t CROSS JOIN "Obligation" o WHERE t.id = $1 AND o.id = $2`,
      [ids.demoTransaction, obligationId],
    );

    expect(result.rows[0]).toEqual({
      transaction_amount: "9007199254740993",
      obligation_amount: "9007199254740993",
      money_type: "bigint",
    });
  });

  it("respinge o atribuire DEMO între apartament și membru REAL", async () => {
    await expectForeignKeyViolation(
      `INSERT INTO "ApartmentAssignment" (id, environment, "apartmentId", "memberId", "validFrom")
       VALUES ($1, 'DEMO', $2, $3, DATE '2026-01-01')`,
      [randomUUID(), ids.demoApartment, ids.realMember],
    );
  });

  it("respinge un extras DEMO legat de un cont REAL", async () => {
    await expectForeignKeyViolation(
      `INSERT INTO "Statement" (id, environment, "bankAccountId", "periodStart", "periodEnd")
       VALUES ($1, 'DEMO', $2, DATE '2026-01-01', DATE '2026-01-31')`,
      [randomUUID(), ids.realAccount],
    );
  });

  it("respinge o tranzacție DEMO legată de un extras REAL", async () => {
    await expectForeignKeyViolation(
      `INSERT INTO "Transaction" (id, environment, "statementId", "bookedAt", "amountMinor")
       VALUES ($1, 'DEMO', $2, TIMESTAMPTZ '2026-01-15 12:00:00+00', 1)`,
      [randomUUID(), ids.realStatement],
    );
  });

  it("respinge o obligație DEMO legată de un apartament REAL", async () => {
    await expectForeignKeyViolation(
      `INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
       VALUES ($1, 'DEMO', $2, DATE '2026-01-01', DATE '2026-01-31', 1)`,
      [randomUUID(), ids.realApartment],
    );
  });

  it("nu presupune unicitatea unei obligații pentru apartament și perioadă înainte de Q-013", async () => {
    const obligationIds = [randomUUID(), randomUUID()];
    await pool.query(
      `INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor") VALUES
       ($1, 'DEMO', $3, DATE '2026-02-01', DATE '2026-02-28', 100),
       ($2, 'DEMO', $3, DATE '2026-02-01', DATE '2026-02-28', 100)`,
      [...obligationIds, ids.demoApartment],
    );
    const result = await pool.query(`SELECT count(*)::int AS count FROM "Obligation" WHERE id = ANY($1::uuid[])`, [obligationIds]);
    expect(result.rows[0].count).toBe(2);
  });

  it("respinge intervale de atribuire sau perioade cu început după sfârșit", async () => {
    await expect(pool.query(
      `INSERT INTO "ApartmentAssignment" (id, environment, "apartmentId", "memberId", "validFrom", "validTo")
       VALUES ($1, 'DEMO', $2, $3, DATE '2026-02-02', DATE '2026-02-01')`,
      [randomUUID(), ids.demoApartment, ids.demoMember],
    )).rejects.toMatchObject({ code: "23514" });

    await expect(pool.query(
      `INSERT INTO "Statement" (id, environment, "bankAccountId", "periodStart", "periodEnd")
       VALUES ($1, 'DEMO', $2, DATE '2026-02-02', DATE '2026-02-01')`,
      [randomUUID(), ids.demoAccount],
    )).rejects.toMatchObject({ code: "23514" });

    await expect(pool.query(
      `INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
       VALUES ($1, 'DEMO', $2, DATE '2026-02-02', DATE '2026-02-01', 100)`,
      [randomUUID(), ids.demoApartment],
    )).rejects.toMatchObject({ code: "23514" });
  });
});
