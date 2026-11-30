import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { parseBankStatement } from "../../src/lib/imports/bank/parse";
import { bankFingerprint, bankTransactionHash, planBankImport } from "../../src/lib/imports/bank/plan";

const fixture = (name) => readFile(new URL("../../fixtures/demo-stage92/" + name, import.meta.url));
it("normalizează cele șase extrase în bani întregi", async () => {
  for (const format of ["csv", "xlsx"]) for (const month of ["01", "02", "03"]) {
    const statement = parseBankStatement(format, await fixture(`2026-${month}.${format}`));
    expect(statement.start).toBe(`2026-${month}-01`);
    expect(statement.opening + statement.rows.reduce((sum, row) => sum + row.amount, 0n)).toBe(statement.closing);
    expect(statement.rows.some(row => row.payer && row.iban)).toBe(true);
  }
});
it("respinge structura invalidă în ambele formate", async () => {
  expect(() => parseBankStatement("xlsx", Buffer.alloc(1024 * 1024 + 1))).toThrow(/Dimensiune/);
  const largeZip = await fixture("arhiva-dimensiune.xlsx");
  expect(() => parseBankStatement("xlsx", largeZip)).toThrow(/decomprimare/);
  for (const format of ["csv", "xlsx"]) {
    for (const name of [`invalid.${format}`, `problematic.${format}`]) {
      const bytes = await fixture(name);
      expect(() => parseBankStatement(format, bytes)).toThrow();
    }
  }
});
it("blochează diferența de un ban și păstrează lipsa soldurilor", async () => {
  const diff = parseBankStatement("csv", await fixture("un-ban.csv"));
  const missing = parseBankStatement("csv", await fixture("fara-solduri.csv"));
  expect(planBankImport(diff, []).errors.join()).toMatch(/diferență/i);
  expect(planBankImport(missing, [])).toMatchObject({ errors: [], confirmed: false });
});

it("păstrează ghilimelele, liniile CSV și caracterele XML", async () => {
  const csv = parseBankStatement("csv", await fixture("2026-01.csv"));
  expect(csv.rows[1].description).toContain('"B"');
  expect(csv.rows[2].description).toContain("\n");
  const xlsx = parseBankStatement("xlsx", await fixture("2026-01.xlsx"));
  expect(xlsx.rows.at(-1).description).toBe("Utilități & servicii");
});

it("cere mapare unu-la-unu pentru apariții multiple echivalente", async () => {
  const statement = parseBankStatement("csv", await fixture("legitime-identice.csv"));
  const canonical = {
    ...statement,
    id: "canonical",
    rows: statement.rows.map((row, i) => ({ ...row, id: String(i + 1), namespace: null })),
  };
  const [first, second] = statement.rows.map(row => row.position);
  expect(planBankImport(statement, [canonical]).counts.uncertain).toBe(2);
  expect(planBankImport(statement, [canonical], { [first]: "1", [second]: "1" }).errors.join()).toMatch(/două ori/);
  expect(planBankImport(statement, [canonical], { [first]: "1", [second]: "2" })).toMatchObject({
    errors: [], segments: [], counts: { identified: 2, new: 0, duplicate: 2, uncertain: 0 },
  });
});

it("versiunea de identitate include profilul, mediul, contul și ID-ul, fără a schimba amprenta de candidat", () => {
  const context = { environment: "DEMO", accountId: "account", currency: "RON", format: "xlsx" };
  const row = { date: "2026-01-02", amount: 123n, reference: "  Referință   A  ", bankId: "x" };
  const hash = bankTransactionHash(context, row);
  expect(hash).toMatch(/^[a-f0-9]{64}$/);
  expect(bankTransactionHash(context, { ...row, reference: "Referință A".normalize("NFD") })).toBe(hash);
  for (const change of [{ bankId: "y" }, { bankId: null }, { date: "2026-01-03" }, { amount: 124n }, { reference: "B" }]) {
    expect(bankTransactionHash(context, { ...row, ...change })).not.toBe(hash);
  }
  for (const change of [{ format: "csv" }, { accountId: "other" }, { environment: "REAL" }, { currency: "EUR" }]) {
    expect(bankTransactionHash({ ...context, ...change }, row)).not.toBe(hash);
  }
  expect(bankFingerprint(context.accountId, { ...row, bankId: "y" })).toBe(bankFingerprint(context.accountId, row));
  expect(bankTransactionHash(context, { ...row, bankId: null })).toBe(bankTransactionHash(context, { ...row, bankId: null }));
});

it("refuză referința incompatibilă la repetarea aceluiași identificator bancar", async () => {
  const statement = parseBankStatement("xlsx", await fixture("2026-01.xlsx"));
  const rows = statement.rows.map(row => ({ ...row, id: String(row.position), namespace: "xlsx" }));
  const target = rows.find(row => row.bankId);
  target.reference = "CONTRADICȚIE";
  const plan = planBankImport(statement, [{ ...statement, id: "canonical", rows }]);
  expect(plan.errors.join()).toMatch(/referință incompatibilă/);
});
