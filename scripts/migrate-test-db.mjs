import "dotenv/config";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createVerifiedTestPool } from "../tests/db/test-database.mjs";

const { pool, connectionString } = await createVerifiedTestPool();
await pool.end();

const prismaCli = fileURLToPath(
  new URL("../node_modules/prisma/build/index.js", import.meta.url),
);
const child = spawn(process.execPath, [prismaCli, "migrate", "deploy"], {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: connectionString,
    P25_TEST_DATABASE_URL: connectionString,
  },
});

child.on("error", (error) => {
  process.stderr.write(`Nu am putut porni Prisma: ${error.message}\n`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
