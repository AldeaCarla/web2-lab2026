import "dotenv/config";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createVerifiedTestPool } from "../db/test-database.mjs";

const { pool } = await createVerifiedTestPool();
const client = await pool.connect();
const schema = `p25_test_${randomBytes(6).toString("hex")}`;
try {
  await client.query("BEGIN");
  await client.query(`CREATE SCHEMA ${schema}`);
  await client.query(`SET LOCAL search_path TO ${schema}`);
  const target = "20261130120000_stage95_roles_portal";
  const migrations = (await readdir(new URL("../../prisma/migrations/", import.meta.url)))
    .filter(name => /^\d/.test(name) && name <= target).sort();
  assert.equal(migrations.at(-1), target);
  const apply = async (name) => client.query((await readFile(new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8")).replace(/^(BEGIN;|COMMIT;)$/gm, ""));
  for (const name of migrations.slice(0, -1)) await apply(name);
  const { rows: [owner] } = await client.query(`
    INSERT INTO "User" ("id", "email", "updatedAt")
    VALUES (gen_random_uuid(), 'migration@p25.test', now()) RETURNING id
  `);
  await client.query(`
    INSERT INTO "UserRole" ("id", environment, "userId", "roleId")
    SELECT gen_random_uuid(), 'REAL', $1, id FROM "Role" WHERE code = 'membru'
  `, [owner.id]);
  const { rows: [member] } = await client.query(`
    INSERT INTO "Member" (id, environment, "displayName") VALUES (gen_random_uuid(), 'REAL', 'Membru fictiv') RETURNING id
  `);
  await client.query('INSERT INTO "PortalMemberLink" ("userId", "memberId") VALUES ($1,$2)', [owner.id, member.id]);
  await client.query(`
    INSERT INTO "Invitation" (id, email, "roleCode", "tokenHash", "expiresAt", "invitedBy")
    VALUES (gen_random_uuid(), 'invitation@p25.test', 'casier', 'synthetic-hash', now() + interval '1 day', $1)
  `, [owner.id]);
  const { rows: [apartment] } = await client.query(`
    INSERT INTO "Apartment" (id, environment, label) VALUES (gen_random_uuid(), 'REAL', 'Apartament fictiv') RETURNING id
  `);
  await client.query(`
    INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
    VALUES (gen_random_uuid(), 'REAL', $1, '2026-01-01', '2026-01-31', 12345)
  `, [apartment.id]);
  const { rows: tables } = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename");
  async function manifest() {
    const values = [];
    for (const { tablename } of tables) {
      const { rows } = await client.query(`SELECT to_jsonb(t) - $1::text AS row FROM "${tablename}" t
        WHERE $2::text <> 'Role' OR to_jsonb(t) ->> 'code' <> 'cenzor' ORDER BY 1`, [tablename === "Invitation" ? "environments" : "", tablename]);
      values.push([tablename, rows.length, createHash("sha256").update(JSON.stringify(rows)).digest("hex")]);
    }
    return values;
  }
  const before = await manifest();
  await apply(target);
  assert.deepEqual((await client.query("SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename")).rows, tables);
  assert.deepEqual(await manifest(), before);
  assert.equal((await client.query("SELECT count(*)::int AS n FROM \"Role\" WHERE code = 'cenzor'")).rows[0].n, 1);
  assert.deepEqual((await client.query('SELECT environments FROM "Invitation"')).rows[0].environments, "{}");
  console.log(`Upgrade 9.4 → 9.5: ${before.length} tabele comparate, rândurile preexistente identice.`);
} finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
