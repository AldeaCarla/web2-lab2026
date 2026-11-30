import "dotenv/config";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createVerifiedTestPool } from "../tests/db/test-database.mjs";
import { seedStage95 } from "../tests/browser/stage95-fixtures.mjs";
import { stage5ApartmentLabel, stage5BankLabel } from "../src/lib/imports/scope.mjs";

export async function startDemo(profile, { password, port = 3095 } = {}) {
  if (!["bloc-a", "banca-portal"].includes(profile)) throw new Error("Alege profilul bloc-a sau banca-portal.");
  if (!Number.isInteger(port) || port < 3095 || port > 3199) throw new Error("Portul demonstrației trebuie să fie 3095–3199.");
  const verified = await createVerifiedTestPool();
  await verified.pool.end();
  const url = new URL(verified.connectionString);
  url.searchParams.set("schema", `p25_test_${randomBytes(6).toString("hex")}`);
  const baseURL = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env, DATABASE_URL: url.href, P25_TEST_DATABASE_URL: url.href, P25_TEST_MODE: "1",
    BETTER_AUTH_URL: baseURL, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    P25_BOOTSTRAP_TOKEN: "", P25_ENABLE_BANK_IMPORTS: profile === "banca-portal" ? "1" : "0",
    P25_IBAN_HMAC_DEMO: randomBytes(32).toString("hex"), P25_IBAN_HMAC_REAL: "",
    P25_REAL_ASSOCIATION_NAME: "Asociație fictivă pentru probe REAL",
  };
  delete env.P25_DEMO_PASSWORD;
  const migrate = spawnSync(process.execPath, ["scripts/migrate-test-db.mjs"], { env, stdio: "inherit" });
  if (migrate.status !== 0) throw new Error("Migrarea schemei demonstrative a eșuat.");
  const saved = process.env.P25_TEST_DATABASE_URL;
  process.env.P25_TEST_DATABASE_URL = url.href;
  let pool;
  try { ({ pool } = await createVerifiedTestPool()); }
  finally {
    if (saved === undefined) delete process.env.P25_TEST_DATABASE_URL;
    else process.env.P25_TEST_DATABASE_URL = saved;
  }
  let app;
  try {
    const accounts = await seedStage95(pool, password, { portal: profile === "banca-portal" });
    if (profile === "bloc-a") {
      for (let number = 1; number <= 19; number++) {
        await pool.query('INSERT INTO "Apartment" (id,environment,label,code) VALUES (gen_random_uuid(),\'DEMO\',$1,$2)', [stage5ApartmentLabel(number), String(number)]);
      }
      await pool.query('INSERT INTO "BankAccount" (id,environment,label) VALUES (gen_random_uuid(),\'DEMO\',$1)', [stage5BankLabel]);
    } else {
      await pool.query(`INSERT INTO "BankAccount" (id,environment,label,"importAccountCode")
        VALUES (gen_random_uuid(),'DEMO','Cont CSV fictiv','P25-DEMO-CSV'),(gen_random_uuid(),'DEMO','Cont XLSX fictiv','P25-DEMO-XLSX'),
          (gen_random_uuid(),'DEMO','Cont flux didactic','P25-DEMO-FLUX')`);
      await pool.query(`WITH apartments AS (
        INSERT INTO "Apartment" (id,environment,label,code)
        VALUES (gen_random_uuid(),'DEMO','Scenariu A10','A10'),(gen_random_uuid(),'DEMO','Scenariu A11','A11')
        RETURNING id,code
      )
      INSERT INTO "Obligation" (id,environment,"apartmentId","periodStart","periodEnd","dueAt","amountMinor")
      SELECT gen_random_uuid(),'DEMO',id,month::date,(month::date + interval '1 month - 1 day')::date,current_date-2, amount
      FROM apartments JOIN (VALUES ('A10','2026-01-01',10000),('A11','2026-01-01',20000),('A11','2026-02-01',18000))
        AS m(code,month,amount) USING (code)`);
      await pool.query(`INSERT INTO "PenaltyPolicyVersion" (id,environment,"startsOn","dailyBasisPoints","capBasisPoints","graceDays","actorId","recordedAt")
        VALUES (gen_random_uuid(),'DEMO',current_date-10,2,1000,1,$1,now()-interval '11 days')`, [accounts.administrator.id]);
    }
    app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
      env, stdio: "inherit",
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      if (app.exitCode !== null || app.signalCode !== null) break;
      try {
        if ((await fetch(baseURL + "/login", { signal: AbortSignal.timeout(1000) })).ok && app.exitCode === null) {
          return { baseURL, accounts, pool, app, close: async () => { app.kill(); await pool.end(); } };
        }
      } catch { /* Serverul pornește. */ }
      await delay(150);
    }
    throw new Error("Aplicația demonstrativă nu a pornit.");
  } catch (error) {
    app?.kill();
    await pool.end();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const password = process.env.P25_DEMO_PASSWORD;
  if (!password || password.length < 12) throw new Error("Setează P25_DEMO_PASSWORD în memorie, minimum 12 caractere.");
  const demo = await startDemo(process.argv[2], { password });
  console.log(demo.baseURL);
  for (const account of Object.values(demo.accounts)) console.log(account.email);
  process.once("SIGINT", () => demo.app.kill());
  process.once("SIGTERM", () => demo.app.kill());
  await new Promise(resolve => demo.app.once("exit", resolve));
  await demo.pool.end();
}
