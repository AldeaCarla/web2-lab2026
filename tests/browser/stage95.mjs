import "dotenv/config";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createVerifiedTestPool } from "../db/test-database.mjs";
import { seedStage95 } from "./stage95-fixtures.mjs";

const chromePath = process.env.P25_CHROME;
assert(chromePath, "Setează P25_CHROME către executabilul Chrome.");
const output = process.env.P25_SCREENSHOTS ?? await mkdtemp(join(tmpdir(), "p25-stage95-shots-"));
await mkdir(output, { recursive: true });

const verified = await createVerifiedTestPool();
await verified.pool.end();
const url = new URL(verified.connectionString);
const schema = `p25_test_${randomBytes(6).toString("hex")}`;
url.searchParams.set("schema", schema);
const base = "http://127.0.0.1:3095";
const env = { ...process.env, DATABASE_URL: url.toString(), P25_TEST_DATABASE_URL: url.toString(),
  P25_TEST_MODE: "1", BETTER_AUTH_URL: base, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  P25_REAL_ASSOCIATION_NAME: "Asociație fictivă REAL",
};
const migrate = spawnSync("npm", ["run", "db:migrate:test"], { env, stdio: "inherit" });
assert.equal(migrate.status, 0, "Migrarea schemei de browser");
process.env.P25_TEST_DATABASE_URL = url.toString();
const { pool } = await createVerifiedTestPool();
const accounts = await seedStage95(pool);
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3095"], { env, stdio: "inherit" });
const profile = await mkdtemp(join(tmpdir(), "p25-stage95-chrome-"));
const chrome = spawn(chromePath, ["--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  "--remote-debugging-pipe", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
let serial = 0;
let buffer = "";
const pending = new Map();
let lastSignIn = 0;
let signInCount = 0;

function command(method, params = {}, sessionId) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 12000);
    pending.set(id, ({ error, result }) => {
      clearTimeout(timeout);
      if (error) reject(new Error(`${method}: ${error.message}`));
      else resolve(result);
    });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}

chrome.stdio[4].setEncoding("utf8").on("data", chunk => {
  buffer += chunk;
  for (let next; (next = buffer.indexOf("\0")) !== -1;) {
    const event = JSON.parse(buffer.slice(0, next));
    buffer = buffer.slice(next + 1);
    const handler = pending.get(event.id);
    if (handler) { pending.delete(event.id); handler(event); }
  }
});

async function retry(predicate, label) {
  for (let attempt = 0; attempt < 75; attempt++) {
    try { if (await predicate()) return; } catch (error) {
      if (!/fetch failed|context|navigat/i.test(String(error))) throw error;
    }
    await delay(150);
  }
  assert.fail(label);
}

async function browserPage(width) {
  const { browserContextId } = await command("Target.createBrowserContext");
  const { targetId } = await command("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await command("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => command(method, params, sessionId);
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height: width === 390 ? 844 : 1020, deviceScaleFactor: 1, mobile: false });
  return {
    send,
    async evaluate(fn, ...args) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression: `(${fn.toString()})(${args.map(value => JSON.stringify(value)).join(",")})`,
        returnByValue: true, awaitPromise: true,
      });
      if (exceptionDetails) throw new Error(result.description ?? exceptionDetails.text);
      return result.value;
    },
    async visit(path, heading) {
      await send("Page.navigate", { url: base + path });
      await retry(() => this.evaluate((expected, target) => document.readyState === "complete"
        && location.pathname === target && document.querySelector("h1")?.textContent.includes(expected), heading, path.split("?")[0]), `Pagina ${path}`);
    },
    async login(role) {
      await this.visit("/login", "Autentificare");
      // Better Auth allows three sign-in requests per ten seconds.
      await delay(signInCount % 3 === 0 ? Math.max(700, 10_500 - (Date.now() - lastSignIn)) : 700);
      lastSignIn = Date.now();
      signInCount++;
      const { email, password } = accounts[role];
      await this.evaluate((user, secret) => {
        document.querySelector('[name="email"]').value = user;
        document.querySelector('[name="password"]').value = secret;
        document.querySelector('button[type="submit"], form button.p25-button').click();
      }, email, password);
      try {
        await retry(() => this.evaluate(() => location.pathname !== "/login" && Boolean(document.querySelector(".p25-app h1"))), `Autentificare ${role}`);
      } catch (error) {
        const view = await this.evaluate(() => ({ path: location.pathname, heading: document.querySelector("h1")?.textContent,
          alert: document.querySelector('[role="alert"]')?.textContent }));
        throw new Error(`${error.message}: ${JSON.stringify(view)}`);
      }
    },
    async status(path, method = "GET", body) {
      return this.evaluate(async (input, verb, value) => (await fetch(input, {
        method: verb, redirect: "manual", ...(value === null ? {} : { body: JSON.stringify(value), headers: { "Content-Type": "application/json" } }),
      })).status, path, method, body ?? null);
    },
    async capture(label) {
      await this.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
      assert(await this.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Overflow ${label}`);
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(output, `${label}.png`), Buffer.from(data, "base64"));
    },
    async close() { await command("Target.disposeBrowserContext", { browserContextId }); },
  };
}

async function pdfText(page, path) {
  const result = await page.evaluate(async href => {
    const response = await fetch(href);
    return { status: response.status, type: response.headers.get("content-type"),
      cache: response.headers.get("cache-control"), data: Array.from(new Uint8Array(await response.arrayBuffer())) };
  }, path);
  assert.equal(result.status, 200);
  assert.equal(result.type, "application/pdf");
  assert.equal(result.cache, "private, no-store");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(result.data), useSystemFonts: false });
  const doc = await task.promise;
  try {
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pdfPage = await doc.getPage(n);
      pages.push((await pdfPage.getTextContent()).items.map(item => item.str ?? "").join(" "));
    }
    return pages.join(" ").replace(/\s+/g, " ");
  } finally { await task.destroy(); }
}

async function state() {
  const { rows } = await pool.query(`SELECT
    (SELECT count(*) FROM "User") AS users,
    (SELECT count(*) FROM "UserRole") AS grants,
    (SELECT count(*) FROM "Invitation") AS invitations,
    (SELECT count(*) FROM "ImportDocument") AS imports,
    (SELECT count(*) FROM "Reconciliation") AS allocations,
    (SELECT count(*) FROM "AuthAuditEvent") AS audit`);
  return rows[0];
}

try {
  await retry(async () => (await fetch(`${base}/login`)).ok, "Instanța browser nu a pornit");
  for (const width of [1440, 390]) {
    if (width === 390) {
      await pool.query(`INSERT INTO "UserRole" (id,environment,"userId","roleId")
        SELECT gen_random_uuid(),'REAL',$1,id FROM "Role" WHERE code='cenzor'`, [accounts.cenzor.id]);
    }
    for (const role of Object.keys(accounts).filter(role => !process.env.P25_BROWSER_ROLE || role === process.env.P25_BROWSER_ROLE)) {
      const page = await browserPage(width);
      try {
        await page.login(role);
        const staff = ["administrator", "casier", "cenzor"].includes(role);
        const operator = ["administrator", "casier"].includes(role);
        if (staff) {
          await page.visit("/reconciliere", "Reconciliere bancară");
          assert.equal(await page.evaluate(() => document.body.innerText.includes("Reconciliază automat")), operator);
          await page.visit("/rapoarte", "Rapoarte");
          assert.equal(await page.evaluate(() => Boolean(document.querySelector('a[href^="/api/reports/"]'))), operator);
          assert.equal(await page.status("/api/reports/demo"), operator ? 200 : 403);
          assert.equal(await page.status("/api/reports/real"), operator ? 200 : 403);
          assert.equal(await page.status("/api/portal/demo/pdf"), 403);
          assert.equal(await page.status("/api/portal/real/pdf"), 403);
          assert.equal(await page.status("/admin"), role === "administrator" ? 200 : 404);
          assert.equal(await page.status("/audit"), role === "administrator" ? 200 : 404);
          assert.equal(await page.status("/importuri"), operator ? 200 : 404);
          for (const path of ["/real/finante", "/real/reconciliere", "/real/rapoarte"]) {
            assert.equal(await page.status(path), operator || width === 390 ? 200 : 404);
          }
          const before = await state();
          assert.equal(await page.status("/api/imports", "POST", {}), operator ? 400 : 403);
          assert.equal(await page.status("/api/auth/bootstrap", "POST", {}), 400);
          assert.equal(await page.status("/api/invitations/accept", "POST", {}), 400);
          assert.equal(await page.status("/api/auth/sign-up/email", "POST", {}), 403);
          assert.deepEqual(await state(), before);
          if (role === "administrator") {
            await page.visit("/admin", "Administrare");
            assert(await page.evaluate(() => document.querySelector('select[aria-label="Rol pentru administrator@p25.test"]').matches(":disabled")));
          }
          if (role === "casier") await page.visit("/importuri", "Import documente");
          if (role === "cenzor") await page.visit("/finante", "Obligații");
        } else {
          const demo = role === "membru-demo";
          const scope = demo ? "demo" : "real";
          const other = demo ? "real" : "demo";
          const endpoint = `/api/portal/${scope}/pdf`;
          const path = demo ? "/demo/portal" : "/portal";
          const month = accounts[role].month;
          await page.visit(path, "Portalul meu");
          assert.equal(await page.status(demo ? "/portal" : "/demo/portal"), 404);
          for (const denied of ["/admin", "/audit", "/finante", "/real/finante", "/reconciliere", "/real/reconciliere", "/rapoarte", "/real/rapoarte", "/importuri"]) {
            assert.equal(await page.status(denied), 404, denied);
          }
          const before = await state();
          assert.equal(await page.status("/api/imports", "POST", {}), 403);
          assert.equal(await page.status("/api/reports/demo"), 403);
          assert.equal(await page.status("/api/reports/real"), 403);
          assert.equal(await page.status(`/api/portal/${other}/pdf?luna=${month}`), 403);
          assert.equal(await page.status(`${endpoint}?luna=${month}&memberId=${accounts[demo ? "membru-real" : "membru-demo"].id}`), 400);
          assert.equal(await page.status(`${endpoint}?luna=${month}&luna=${month}`), 400);
          assert.equal(await page.status(`${endpoint}?luna=1900-01`), 404);
          assert.deepEqual(await state(), before);
          const body = await page.evaluate(() => document.body.innerText);
          for (const visible of ["190,00", "Scadență apropiată", "Scadență depășită", "Scadentă astăzi", "325,75", "225,75"]) assert(body.includes(visible), visible);
          for (const secret of ["VECIN-SINTETIC", "FOST-LOCATAR", "PLĂTITOR-SINTETIC", "DESCRIERE-SINTETICĂ", "9.876,54"]) assert(!body.includes(secret));
          assert.equal(await page.status(`${endpoint}?luna=${month}`), 200);
          if (width === 1440) {
            const link = await page.evaluate((suffix) => [...document.querySelectorAll("a")].find(a => a.href.endsWith(suffix))?.getAttribute("href"), `luna=${month}`);
            assert.equal(link, `${endpoint}?luna=${month}`);
            const pdf = await pdfText(page, link);
            for (const value of ["Extras personal", "325,75", "100,00", "225,75", "Necalculată"]) assert(pdf.includes(value), value);
            assert.equal(pdf.includes("DATE FICTIVE"), demo);
            for (const secret of ["VECIN-SINTETIC", "FOST-LOCATAR", "PLĂTITOR-SINTETIC", "9.876,54"]) assert(!pdf.includes(secret));
          }
        }
        if (width === 390) {
          await page.evaluate(() => document.querySelector('summary[aria-label="Meniu"]').click());
          assert(await page.evaluate(() => document.querySelector(".p25-mobile-menu").open));
          await page.evaluate(() => document.querySelector('summary[aria-label="Meniu"]').click());
        }
        await page.capture(`${role}-${width}`);
        if (role === "administrator" && width === 1440) {
          await page.evaluate(() => {
            const form = document.querySelector('input[name="email"]').form;
            form.elements.email.value = "invitat-browser@p25.test";
            form.elements.role.value = "cenzor";
            form.querySelector('input[value="DEMO"]').click();
            form.querySelector("button").click();
          });
          await retry(() => page.evaluate(() => document.querySelector('[role="status"]')?.textContent.includes("Invitație creată")), "Formular invitație administrator");
          const { rows: [invite] } = await pool.query('SELECT "roleCode", environments::text AS scopes FROM "Invitation" WHERE email=$1', ["invitat-browser@p25.test"]);
          assert.deepEqual(invite, { roleCode: "cenzor", scopes: "{DEMO}" });
        }
        await page.visit("/account/password", "Schimbă parola");
        if (role === "cenzor" && width === 390) {
          await delay(350);
          await page.evaluate((oldPassword, newPassword) => {
            document.querySelector('[name="currentPassword"]').value = oldPassword;
            document.querySelector('[name="newPassword"]').value = newPassword;
            document.querySelector('[name="confirm"]').value = newPassword;
            document.querySelector("form button.p25-button").click();
          }, accounts[role].password, randomBytes(24).toString("base64url"));
          await retry(() => page.evaluate(() => document.querySelector('[role="status"]')?.textContent.includes("Parola a fost schimbată")), "Schimbare parolă cenzor");
        }
        console.log(`Browser ${width}: ${role} — trecut`);
      } finally { await page.close(); }
    }
  }

  const person = accounts["membru-demo"];
  const page = await browserPage(1440);
  try {
    await page.login("membru-demo");
    const path = `/api/portal/demo/pdf?luna=${person.month}`;
    assert.equal(await page.status(path), 200);
    const checks = [
      ['UPDATE "ApartmentAssignment" SET "validTo"=current_date WHERE id=$1', 'UPDATE "ApartmentAssignment" SET "validTo"=NULL WHERE id=$1', person.assignment],
      ['DELETE FROM "PortalMemberLink" WHERE "userId"=$1', `INSERT INTO "PortalMemberLink" ("userId","memberId",environment)
        SELECT $1,"memberId",environment FROM "ApartmentAssignment" WHERE id=$2`, person.id, person.assignment],
      ['DELETE FROM "UserRole" WHERE "userId"=$1', `INSERT INTO "UserRole" (id,environment,"userId","roleId") SELECT gen_random_uuid(),'DEMO',$1,id FROM "Role" WHERE code='membru'`, person.id],
      [`UPDATE "UserRole" SET "roleId"=(SELECT id FROM "Role" WHERE code='casier') WHERE "userId"=$1`,
        `UPDATE "UserRole" SET "roleId"=(SELECT id FROM "Role" WHERE code='membru') WHERE "userId"=$1`, person.id],
      ['UPDATE "User" SET "disabledAt"=now() WHERE id=$1', 'UPDATE "User" SET "disabledAt"=NULL WHERE id=$1', person.id],
    ];
    for (const [revoke, restore, id, assignment] of checks) {
      await pool.query(revoke, [id]);
      assert.equal(await page.status(path), 403);
      assert(await page.evaluate(async () => !(await (await fetch("/demo/portal")).text()).includes("325,75")));
      await pool.query(restore, assignment ? [id, assignment] : [id]);
      assert.equal(await page.status(path), 200);
    }
    console.log("Revocare cu sesiune existentă: cinci cazuri, portal și PDF — trecut");
    await pool.query(`INSERT INTO "Reconciliation" (id,environment,"transactionId","apartmentId","obligationId","amountMinor","effectiveAt")
      SELECT gen_random_uuid(), obligation.environment, credit.id, obligation."apartmentId", obligation.id, obligation."amountMinor", now()
      FROM "ApartmentAssignment" assignment
      JOIN "Obligation" obligation ON obligation."apartmentId"=assignment."apartmentId" AND obligation.environment=assignment.environment
      JOIN "PaymentIdentification" source ON source."apartmentId"=assignment."apartmentId" AND source.environment=assignment.environment
      JOIN "Transaction" credit ON credit.id=source."transactionId" AND credit.environment=source.environment
      WHERE assignment.id=$1 AND obligation."amountMinor"=15000 AND credit."amountMinor"=19000`, [person.assignment]);
    await page.visit("/demo/portal", "Portalul meu");
    assert(!(await page.evaluate(() => document.body.innerText.includes("Scadentă astăzi"))));
    console.log("Plata integrală elimină alerta la reîncărcare — trecut");
  } finally { await page.close(); }
  console.log(`Capturi: ${output}`);
} finally {
  chrome.kill();
  app.kill();
  await pool.end();
}
