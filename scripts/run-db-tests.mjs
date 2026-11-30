import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createVerifiedTestPool } from "../tests/db/test-database.mjs";

const { pool, connectionString } = await createVerifiedTestPool();
await pool.end();

const url = new URL(connectionString);
const freshSchema = process.argv.includes("--fresh-schema");
if (freshSchema) url.searchParams.set("schema", `p25_test_${randomBytes(6).toString("hex")}`);
const testEnv = {
  ...process.env,
  DATABASE_URL: url.toString(),
  P25_TEST_DATABASE_URL: url.toString(),
  P25_TEST_MODE: "1",
};

if (freshSchema) {
  const migrate = fileURLToPath(new URL("./migrate-test-db.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [migrate], { stdio: "inherit", env: testEnv });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const vitestCli = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));
const child = spawn(
  process.execPath,
  // The suites share one isolated database and manage their own fixtures.
  [vitestCli, "run", "tests/db", "--no-file-parallelism"],
  { stdio: "inherit", env: testEnv },
);

child.on("error", (error) => {
  process.stderr.write(`Nu am putut porni Vitest: ${error.message}\n`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
