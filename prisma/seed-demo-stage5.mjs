import "dotenv/config";
import pg from "pg";
import { importEnvironment, stage5ApartmentLabel, stage5BankLabel } from "../src/lib/imports/scope.mjs";

const url = new URL(process.env.DATABASE_URL ?? "");
if (url.protocol !== "postgresql:" || !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.port !== "5432" || url.pathname !== "/p25_demo_stage5") {
  throw new Error("Seed-ul Etapei 5 acceptă numai baza locală p25_demo_stage5 pe portul 5432.");
}

const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
try {
  await client.query("BEGIN");
  const { rows: [identity] } = await client.query("SELECT current_database() AS name");
  if (identity.name !== "p25_demo_stage5") throw new Error("Baza DEMO a Etapei 5 nu a fost confirmată.");

  for (let number = 1; number <= 19; number += 1) {
    const id = `7a9c144b-3992-426f-b251-${String(number).padStart(12, "0")}`;
    await client.query(
      'INSERT INTO "Apartment" (id, environment, label) VALUES ($1, $2, $3) ON CONFLICT (id, environment) DO NOTHING',
      [id, importEnvironment, stage5ApartmentLabel(number)],
    );
  }
  await client.query(
    'INSERT INTO "BankAccount" (id, environment, label) VALUES ($1, $2, $3) ON CONFLICT (id, environment) DO NOTHING',
    ["7a9c144b-3992-426f-b251-000000000020", importEnvironment, stage5BankLabel],
  );
  await client.query("COMMIT");
  process.stdout.write("Blocul A DEMO este pregătit pentru import.\n");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
