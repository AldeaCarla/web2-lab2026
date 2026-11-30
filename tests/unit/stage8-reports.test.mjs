import { expect, it } from "vitest";
import { bankSummary, parseReportSelection, reportExpenses, reportObligation } from "../../src/lib/reports/model";

const date = (value) => new Date(value + "T00:00:00Z");
function statement(start, end, opening, closing, credit, debit) {
  return {
    periodStart: date(start), periodEnd: date(end),
    openingBalanceMinor: opening, closingBalanceMinor: closing,
    transactions: [{ amountMinor: credit }, { amountMinor: -debit }],
  };
}
const january = statement("2026-01-01", "2026-01-31", 500000n, 499000n, 1029040n, 1030040n);
const february = statement("2026-02-01", "2026-02-28", 499000n, 498000n, 972400n, 973400n);
const march = statement("2026-03-01", "2026-03-31", 498000n, 497000n, 809950n, 810950n);

it("închide rulajele confirmate pentru o lună și toate lunile", () => {
  expect(bankSummary([february])).toMatchObject({ opening: 499000n, closing: 498000n, credits: 972400n, debits: 973400n, difference: 0n, confirmed: true });
  expect(bankSummary([march, january, february])).toMatchObject({ opening: 500000n, closing: 497000n, credits: 2811390n, debits: 2814390n, difference: 0n, confirmed: true });
});

it("detectează discontinuitatea, lipsa soldurilor și diferența de un ban", () => {
  expect(bankSummary([january, march])).toMatchObject({ difference: -1000n, confirmed: false });
  expect(bankSummary([{ ...january, closingBalanceMinor: null }])).toMatchObject({ difference: null, confirmed: false });
  expect(bankSummary([{ ...january, closingBalanceMinor: 499001n }])).toMatchObject({ difference: 1n, confirmed: false });
  expect(bankSummary([january, { ...february, openingBalanceMinor: 498999n }, march]).confirmed).toBe(false);
  expect(bankSummary([january, january]).confirmed).toBe(false);
});

it("validează selecția fără a extinde implicit perioada pentru o lună invalidă", () => {
  expect(parseReportSelection(null, null)).toEqual({ kind: "intretinere", month: "toate" });
  expect(parseReportSelection("financiar", "2026-02")).toEqual({ kind: "financiar", month: "2026-02" });
  expect(parseReportSelection("financiar", "2026-13")).toBeNull();
  expect(parseReportSelection("necunoscut", "toate")).toBeNull();
});

it("calculează principalul la data raportului și distinge penalitatea zero", () => {
  const payments = [
    { bookedAt: date("2026-01-12"), amountMinor: 4000n },
    { bookedAt: date("2026-02-01"), amountMinor: 6000n },
  ];
  const asOf = date("2026-01-15");
  expect(reportObligation(10000n, null, 10, payments, asOf)).toMatchObject({ paid: 4000n, remaining: 6000n, penalty: null });
  expect(reportObligation(10000n, date("2026-01-10"), 0, payments, asOf).penalty).toBe(0n);
});

it("grupează fiecare debit o singură dată și păstrează categoriile didactice în DEMO", () => {
  const transactions = [
    { amountMinor: -4000n, description: "Plată furnizor gaz" },
    { amountMinor: -1000n, description: "Comision bancar simulat" },
    { amountMinor: 4000n, description: null },
  ];
  expect(reportExpenses("DEMO", transactions)).toEqual([["Comisioane bancare", 1000n], ["Gaz", 4000n]]);
  expect(reportExpenses("REAL", transactions)).toEqual([["Necategorizate", 5000n]]);
});

it("generează PDF A4 multipagină cu antet, total, diacritice și numerotare", async () => {
  const { renderReportPdf } = await import("../../src/lib/reports/pdf");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const report = {
    environment: "DEMO",
    association: "Asociația Bloc A",
    title: "Raport de reconciliere",
    period: "Toate lunile",
    generatedAt: "28.11.2026 (UTC)",
    notes: ["Situație: ă â î ș ț"],
    tables: [{
      title: "Tranzacții",
      columns: ["Descriere", "Sumă"],
      rows: [...Array.from({ length: 75 }, (_, i) => [`Tranzacție ${i + 1}`, "1,00 RON"]), ["Total", "75,00 RON"]],
    }],
  };
  const read = async (document) => {
    const task = getDocument({ data: new Uint8Array(await renderReportPdf(document)), stopAtErrors: true });
    try {
      const pdf = await task.promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        expect(page.view[2]).toBeCloseTo(595.28);
        expect(page.view[3]).toBeCloseTo(841.89);
        pages.push((await page.getTextContent()).items.map((item) => item.str).join(" "));
      }
      return pages;
    } finally {
      await task.destroy();
    }
  };
  const pages = await read(report);
  expect(pages.length).toBeGreaterThan(1);
  for (const [index, page] of pages.entries()) {
    expect(page).toContain("Asociația Bloc A");
    expect(page).toContain("DEMO · DATE FICTIVE");
    expect(page).toContain("Descriere");
    expect(page).toContain("Sumă");
    expect(page).toContain(`Pagina ${index + 1} din ${pages.length}`);
  }
  expect(pages[0]).toContain("ă â î ș ț");
  expect(pages.at(-1)).toContain("75,00 RON");
  const real = await read({ ...report, environment: "REAL", association: "Asociația Ștefan", tables: [] });
  expect(real.join()).toContain("Asociația Ștefan");
  expect(real.join()).not.toContain("DEMO");
});

it("diferențele locale care se compensează păstrează soldul neconfirmat", () => {
  const first = { ...january, closingBalanceMinor: january.closingBalanceMinor + 1n };
  const second = { ...february, openingBalanceMinor: february.openingBalanceMinor + 1n };
  expect(bankSummary([first, second])).toMatchObject({ difference: 0n, confirmed: false });
});
