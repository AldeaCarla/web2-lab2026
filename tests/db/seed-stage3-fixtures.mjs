import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createVerifiedTestPool } from "./test-database.mjs";

if (process.env.P25_TEST_MODE !== "1") {
  throw new Error("Seed-ul Stage 3 este permis numai cu P25_TEST_MODE=1.");
}

const fixturePath = fileURLToPath(
  new URL("../../fixtures/demo-stage3/stage3-fixtures.json", import.meta.url),
);
const fixture = JSON.parse(await readFile(fixturePath, "utf8"));

if (
  fixture.fixtureSet !== "P25_STAGE3_DEMO" ||
  fixture.provenance.containsRealData !== false ||
  fixture.provenance.containsPersonalData !== false ||
  fixture.foundation.environment !== "DEMO"
) {
  throw new Error("Fixture-ul nu este identificat ca set fictiv DEMO.");
}

for (const rows of Object.values(fixture.foundation.records)) {
  if (rows.some((row) => row.environment !== "DEMO")) {
    throw new Error("Seed-ul Stage 3 acceptă numai rânduri DEMO fictive.");
  }
}

const { pool } = await createVerifiedTestPool();

async function insertRows(client, table, columns, rows, valuesForRow = (row) => columns.map((column) => row[column])) {
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
  const quotedColumns = columns.map((column) => `"${column}"`).join(", ");
  const query = `INSERT INTO "${table}" (${quotedColumns}) VALUES (${placeholders}) ON CONFLICT (id, environment) DO NOTHING`;

  for (const row of rows) {
    await client.query(query, valuesForRow(row));
  }
}

try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { records } = fixture.foundation;

    await insertRows(client, "Apartment", ["id", "environment", "label"], records.apartments);
    await insertRows(client, "Member", ["id", "environment", "displayName"], records.members);
    await insertRows(
      client,
      "ApartmentAssignment",
      ["id", "environment", "apartmentId", "memberId", "validFrom", "validTo"],
      records.assignments,
    );
    await insertRows(
      client,
      "Obligation",
      ["id", "environment", "apartmentId", "periodStart", "periodEnd", "amountMinor"],
      records.obligations,
    );
    await insertRows(client, "BankAccount", ["id", "environment", "label"], records.bankAccounts);
    await insertRows(
      client,
      "Statement",
      ["id", "environment", "bankAccountId", "periodStart", "periodEnd", "openingBalanceMinor", "closingBalanceMinor"],
      records.statements,
    );
    await insertRows(
      client,
      "Transaction",
      ["id", "environment", "statementId", "bookedAt", "amountMinor"],
      records.transactions,
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  process.stdout.write("Fixture-urile suportate Stage 3 au fost încărcate în p25_test ca DEMO fictiv.\n");
} finally {
  await pool.end();
}
