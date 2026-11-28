import "dotenv/config";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createVerifiedTestPool } from "../tests/db/test-database.mjs";

const { pool, connectionString } = await createVerifiedTestPool();
await pool.end();

const vitestCli = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));
const child = spawn(
  process.execPath,
  // The suites share one isolated database and manage their own fixtures.
  [vitestCli, "run", "tests/db", "--no-file-parallelism"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: connectionString,
      P25_TEST_DATABASE_URL: connectionString,
      P25_TEST_MODE: "1",
    },
  },
);

child.on("error", (error) => {
  process.stderr.write(`Nu am putut porni Vitest: ${error.message}\n`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
