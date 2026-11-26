import "dotenv/config";
import { createHash } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;
const isTestSeed = process.env.P25_TEST_MODE === "1";

if (isTestSeed && !process.env.P25_TEST_DATABASE_URL) {
  throw new Error("P25_TEST_DATABASE_URL este obligatoriu pentru seed-ul de test.");
}

if (!isTestSeed && !connectionString) {
  throw new Error("DATABASE_URL este necesar pentru seed-ul DEMO.");
}

function stableUuid(value) {
  const bytes = createHash("sha256").update(`p25-build-2-demo:${value}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const periods = [
  { start: "2026-01-01", end: "2026-01-31" },
  { start: "2026-02-01", end: "2026-02-28" },
  { start: "2026-03-01", end: "2026-03-31" },
];
const demoObligationAmountMinor = 10_000n;

const pool = isTestSeed
  ? (await import("../tests/db/test-database.mjs")).createVerifiedTestPool().then(
      ({ pool: verifiedPool }) => verifiedPool,
    )
  : new Pool({ connectionString });
const activePool = await pool;

try {
  const client = await activePool.connect();

  try {
    await client.query("BEGIN");

    for (let apartmentNumber = 1; apartmentNumber <= 20; apartmentNumber += 1) {
      const apartmentId = stableUuid(`apartment:${apartmentNumber}`);
      const label = `B2-DEMO-APT-${String(apartmentNumber).padStart(2, "0")}`;

      await client.query(
        `INSERT INTO "Apartment" (id, environment, label)
         VALUES ($1, 'DEMO', $2)
         ON CONFLICT (id, environment) DO NOTHING`,
        [apartmentId, label],
      );

      for (const period of periods) {
        const obligationId = stableUuid(`obligation:${apartmentNumber}:${period.start}`);

        await client.query(
          `INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
           VALUES ($1, 'DEMO', $2, $3::date, $4::date, $5)
           ON CONFLICT (id, environment) DO NOTHING`,
          [obligationId, apartmentId, period.start, period.end, demoObligationAmountMinor.toString()],
        );
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  process.stdout.write("Seed DEMO Build 2 completat: 20 apartamente și 60 obligații.\n");
} finally {
  await activePool.end();
}
