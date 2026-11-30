import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { startDemo } from "../../scripts/demo-stage10.mjs";

const fixtures = name => join(process.cwd(), "fixtures", name);

async function login(browser, demo, role, { viewport, isMobile, hasTouch }) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch });
  const page = await context.newPage();
  await page.goto(demo.baseURL + "/login");
  await page.getByLabel("E-mail").fill(demo.accounts[role].email);
  await page.locator('input[name="password"]').fill(demo.accounts[role].password);
  await page.getByRole("button", { name: "Autentificare" }).click();
  await expect(page.getByRole("button", { name: "Deconectare" })).toBeVisible();
  return { context, page };
}

async function checkPdf(context, href, values, { privatePortal = false, demo = true } = {}) {
  const response = await context.request.get(href);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  const task = getDocument({ data: new Uint8Array(await response.body()), useSystemFonts: false });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const content = await (await doc.getPage(number)).getTextContent();
      pages.push(content.items.map(item => item.str ?? "").join(" ").replace(/\s+/g, " "));
    }
    for (const value of values) {
      if (value instanceof RegExp) expect(pages.join(" ")).toMatch(value);
      else expect(pages.join(" ")).toContain(value);
    }
    for (const page of pages) expect(page.includes("DATE FICTIVE")).toBe(demo);
    for (const [index, page] of pages.entries()) expect(page).toContain(`Pagina ${index + 1} din ${pages.length}`);
    if (privatePortal) for (const marker of ["VECIN-SINTETIC", "FOST-LOCATAR", "PLĂTITOR-SINTETIC", "9.876,54"]) {
      expect(pages.join(" ")).not.toContain(marker);
    }
    return pages.length;
  } finally { await task.destroy(); }
}

async function capture(page, info, name) {
  const result = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  expect(result).toBe(true);
  const dir = "build/stage10/capturi";
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}-${info.project.name}.png`) });
}

async function preview(page, source, format) {
  await page.getByLabel("Format document").selectOption(format);
  await page.getByLabel("Fișier").setInputFiles(source);
  const response = page.waitForResponse(res => res.url().endsWith("/api/imports"));
  await page.getByRole("button", { name: "Previzualizează și validează" }).click();
  return (await response).json();
}

async function confirm(page) {
  const response = page.waitForResponse(res => res.url().endsWith("/api/imports"));
  await page.getByRole("button", { name: "Confirmă importul" }).click();
  expect((await response).status()).toBe(201);
}

async function reconcileAutomatically(page, count) {
  const button = page.getByRole("button", { name: "Reconciliază automat" });
  await button.click();
  await expect(button).toHaveText("Reconciliază automat", { timeout: 20_000 });
  await expect(page.getByRole("status")).toHaveText(`Încasări reconciliate automat: ${count}.`);
}

test("Bloc A: importul celor 12 documente, reconciliere și PDF la ban", async ({ browser }, info) => {
  const demo = await startDemo("bloc-a");
  let session;
  try {
    session = await login(browser, demo, "administrator", info.project.use);
    const { page, context } = session;
    await page.goto(demo.baseURL + "/importuri");
    const families = {
      intretinere: ["Intretinere"],
      "extrase-asociatie": ["Reconciliere_Asociatie"],
      "extrase-locatari": ["Extras_uz_didactic", "Paul_Ionescu"],
    };
    for (const month of ["Ianuarie", "Februarie", "Martie"]) {
      for (const [family, prefixes] of Object.entries(families)) for (const prefix of prefixes) {
        const ext = family === "intretinere" ? "xlsx" : "pdf";
        const file = fixtures(`demo-stage5/${family}/${prefix}_${month}_2026.${ext}`);
        await preview(page, file, "legacy");
        await confirm(page);
      }
    }
    const duplicate = await preview(page, fixtures("demo-stage5/intretinere/Intretinere_Ianuarie_2026.xlsx"), "legacy");
    expect(JSON.stringify(duplicate)).toMatch(/deja importat/i);
    await page.goto(demo.baseURL + "/reconciliere");
    await reconcileAutomatically(page, 57);
    await page.goto(demo.baseURL + "/rapoarte?raport=reconciliere&luna=toate");
    await expect(page.getByText("Diferență de reconciliere")).toBeVisible();
    const link = await page.getByRole("link", { name: "Descarcă PDF" }).getAttribute("href");
    const pageCount = await checkPdf(context, demo.baseURL + link, ["28.113,90", "28.143,90", "4.970,00", "0,00 RON", "Diferență de reconciliere", /-\s*\d[\d.,]*,\d{2}\s*RON/]);
    expect(pageCount).toBeGreaterThan(1);
    await capture(page, info, "reconciliere-bloc-a");
    for (const [report, values] of [
      ["intretinere", ["Obligații", "28.113,90", "0,00 RON", "Necalculată"]],
      ["financiar", ["28.113,90", "28.143,90", "4.970,00", "Comisioane bancare"]],
    ]) {
      await page.goto(demo.baseURL + `/rapoarte?raport=${report}&luna=toate`);
      const href = await page.getByRole("link", { name: "Descarcă PDF" }).getAttribute("href");
      await checkPdf(context, demo.baseURL + href, values);
    }
  } finally { await session?.context.close(); await demo.close(); }
});

test("bancă și portal: importuri, acces direct, confidențialitate și revocare", async ({ browser }, info) => {
  const demo = await startDemo("banca-portal");
  const sessions = [];
  async function signIn(role) {
    const result = await login(browser, demo, role, info.project.use);
    sessions.push(result);
    return result;
  }
  try {
    const admin = await signIn("administrator");
    await admin.page.goto(demo.baseURL + "/admin");
    await expect(admin.page.getByRole("heading", { name: "Administrare", exact: true })).toBeVisible();
    const cashier = await signIn("casier");
    await cashier.page.goto(demo.baseURL + "/importuri");
    for (const format of ["csv", "xlsx"]) {
      const result = await preview(cashier.page, fixtures(`demo-stage92/2026-01.${format}`), format);
      expect(result.counts.new).toBe(3);
      await confirm(cashier.page);
    }
    const overlap = await preview(cashier.page, fixtures("demo-stage92/suprapunere.csv"), "csv");
    expect(overlap.counts.uncertain).toBe(2);
    for (const entry of overlap.review) {
      expect(entry.candidates).toHaveLength(1);
      await cashier.page.getByLabel(`Decizie pentru rândul ${entry.position}`).selectOption(entry.candidates[0].id);
    }
    await confirm(cashier.page);
    const financeFixture = await preview(cashier.page, fixtures("demo-stage10/banca-flux.csv"), "csv");
    expect(financeFixture.counts.new).toBe(4);
    await confirm(cashier.page);
    await cashier.page.goto(demo.baseURL + "/reconciliere");
    await reconcileAutomatically(cashier.page, 1);
    const payment = cashier.page.getByRole("row").filter({ hasText: "Plată didactică fără referință" });
    const form = payment.locator("form").filter({ has: cashier.page.getByLabel("Obligație", { exact: true }) });
    const option = form.locator('select option').filter({ hasText: /Scenariu A11.*ianuarie/ });
    await form.getByLabel("Obligație", { exact: true }).selectOption(await option.getAttribute("value"));
    await form.getByLabel("Sumă alocată").fill("200");
    await form.getByLabel("Justificare alocare").fill("Titular confirmat în scenariul fictiv");
    await form.getByRole("button", { name: "Previzualizează alocarea" }).click();
    await form.getByRole("button", { name: "Confirmă alocarea" }).click();
    await expect(payment.getByText(/Avans disponibil 150,00/)).toBeVisible();
    const advance = payment.locator("form").filter({ has: cashier.page.getByLabel("Obligație", { exact: true }) });
    const february = advance.locator('select option').filter({ hasText: /Scenariu A11.*februarie/ });
    await advance.getByLabel("Obligație", { exact: true }).selectOption(await february.getAttribute("value"));
    await advance.getByLabel("Sumă alocată").fill("150");
    await advance.getByLabel("Justificare alocare").fill("A doua lună, scenariu fictiv");
    await advance.getByRole("button", { name: "Previzualizează alocarea" }).click();
    await advance.getByRole("button", { name: "Confirmă alocarea" }).click();
    await expect(payment.getByText(/Avans disponibil/)).toHaveCount(0);
    const debit = cashier.page.getByRole("row").filter({ hasText: "Retur didactic" });
    await debit.getByText("Gestionează returnarea").click();
    await debit.getByLabel("Încasare returnată").selectOption({ label: "10.01.2026 · 80,00 RON" });
    await debit.getByLabel("Justificare returnare").fill("Debit existent în extrasul didactic");
    await debit.getByLabel("Transfer greșit").check();
    await debit.getByRole("button", { name: "Asociază returnarea" }).click();
    await expect(debit.getByText(/Returnare asociată/)).toBeVisible();
    await capture(cashier.page, info, "reconciliere-casier");
    const censor = await signIn("cenzor");
    await censor.page.goto(demo.baseURL + "/reconciliere");
    await expect(censor.page.getByRole("button", { name: "Reconciliază automat" })).toHaveCount(0);
    expect((await censor.context.request.get(demo.baseURL + "/admin")).status()).toBe(404);
    expect((await censor.context.request.get(demo.baseURL + "/api/reports/demo")).status()).toBe(403);
    expect((await censor.context.request.post(demo.baseURL + "/api/imports", { headers: { origin: demo.baseURL } })).status()).toBe(403);
    await delay(10_100); // Better Auth limitează grupurile de autentificări.
    const member = await signIn("membru-demo");
    await expect(member.page.getByRole("heading", { name: "Portalul meu" })).toBeVisible();
    await expect(member.page.getByText(/Scadentă astăzi/)).toBeVisible();
    await expect(member.page.getByText(/190,00 RON/)).toBeVisible();
    await expect(member.page.getByText("VECIN-SINTETIC")).toHaveCount(0);
    await capture(member.page, info, "portal-notificari");
    const pdf = `${demo.baseURL}/api/portal/demo/pdf?luna=${demo.accounts["membru-demo"].month}`;
    await checkPdf(member.context, pdf, ["Extras personal", "325,75", "100,00", "225,75"], { privatePortal: true });
    expect((await member.context.request.get(pdf + "&memberId=altul")).status()).toBe(400);
    expect((await member.context.request.get(demo.baseURL + "/portal")).status()).toBe(404);
    expect((await member.context.request.get(demo.baseURL + "/api/reports/demo")).status()).toBe(403);
    const realMember = await signIn("membru-real");
    await expect(realMember.page.getByRole("heading", { name: "Portalul meu" })).toBeVisible();
    expect((await realMember.context.request.get(demo.baseURL + "/demo/portal")).status()).toBe(404);
    expect((await realMember.context.request.get(pdf)).status()).toBe(403);
    const realPdf = `${demo.baseURL}/api/portal/real/pdf?luna=${demo.accounts["membru-real"].month}`;
    await checkPdf(realMember.context, realPdf, ["Extras personal", "325,75", "Necalculată"], { privatePortal: true, demo: false });
    const person = demo.accounts["membru-demo"];
    const transitions = [
      ['UPDATE "ApartmentAssignment" SET "validTo"=current_date WHERE id=$1', 'UPDATE "ApartmentAssignment" SET "validTo"=NULL WHERE id=$1', person.assignment],
      ['UPDATE "User" SET "disabledAt"=now() WHERE id=$1', 'UPDATE "User" SET "disabledAt"=NULL WHERE id=$1', person.id],
      [`UPDATE "UserRole" SET "roleId"=(SELECT id FROM "Role" WHERE code='casier') WHERE "userId"=$1`,
        `UPDATE "UserRole" SET "roleId"=(SELECT id FROM "Role" WHERE code='membru') WHERE "userId"=$1`, person.id],
      ['DELETE FROM "UserRole" WHERE "userId"=$1',
        `INSERT INTO "UserRole" (id,environment,"userId","roleId") SELECT gen_random_uuid(),'DEMO',$1,id FROM "Role" WHERE code='membru'`, person.id],
    ];
    for (const [deny, restore, id] of transitions) {
      await demo.pool.query(deny, [id]);
      expect((await member.context.request.get(pdf)).status()).toBe(403);
      const blocked = await member.context.request.get(demo.baseURL + "/demo/portal");
      expect(await blocked.text()).not.toContain("325,75");
      await demo.pool.query(restore, [id]);
      expect((await member.context.request.get(pdf)).status()).toBe(200);
    }
    await demo.pool.query('DELETE FROM "PortalMemberLink" WHERE "userId"=$1', [person.id]);
    expect((await member.context.request.get(pdf)).status()).toBe(403);
    await member.page.reload();
    await expect(member.page.getByText(/Accesul financiar este indisponibil/)).toBeVisible();
  } finally {
    for (const session of sessions) await session.context.close();
    await demo.close();
  }
});
