import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseBankCells, parseDocument } from "../../src/lib/imports/parse";

const months = ["Ianuarie", "Februarie", "Martie"];
const fixture = (path) => readFile(new URL(`../../fixtures/demo-stage5/${path}`, import.meta.url));
const parse = async (path) => parseDocument(path.split("/").at(-1), await fixture(path));

describe("documentele didactice ale Etapei 5", () => {
  it("citește toate cele 57 de obligații din valorile Excel salvate", async () => {
    const lists = await Promise.all(months.map((month) => parse(`intretinere/Intretinere_${month}_2026.xlsx`)));
    expect(lists.map((list) => list.rows.length)).toEqual([19, 19, 19]);
    expect(lists.map((list) => list.rows.reduce((sum, row) => sum + row.amount, 0n))).toEqual([
      1029040n, 972400n, 809950n,
    ]);
  });

  it("citește 75 de mișcări și verifică legătura cu listele și justificativele", async () => {
    let credits = 0n;
    let balance = 500000n;
    for (const month of months) {
      const list = await parse(`intretinere/Intretinere_${month}_2026.xlsx`);
      const statement = await parse(`extrase-asociatie/Reconciliere_Asociatie_${month}_2026.pdf`);
      expect(statement.rows).toHaveLength(25);
      expect(statement.opening).toBe(balance);
      balance = statement.closing;
      for (const row of list.rows) {
        const label = `ap. ${String(row.apartment).padStart(2, "0")} /`;
        expect(statement.rows.find((movement) => movement.description.includes(label))?.amount).toBe(row.amount);
        credits += row.amount;
      }
      for (const [prefix, apartment] of [["Extras_uz_didactic", 1], ["Paul_Ionescu", 19]]) {
        const evidence = await parse(`extrase-locatari/${prefix}_${month}_2026.pdf`);
        expect(evidence.kind).toBe("RESIDENT");
        expect(evidence.apartment).toBe(apartment);
        expect(evidence.amount).toBe(list.rows.find((row) => row.apartment === apartment)?.amount);
        expect(statement.rows.find((row) => row.description.includes(`ap. ${String(apartment).padStart(2, "0")} /`) && row.date === evidence.date)?.amount).toBe(evidence.amount);
      }
    }
    expect(credits).toBe(2811390n);
    expect(balance).toBe(497000n);
  });

  it("respinge o listă al cărei total salvat diferă cu un ban", async () => {
    const bytes = await fixture("intretinere/Intretinere_Ianuarie_2026.xlsx");
    const entries = unzipSync(bytes);
    const sheet = "xl/worksheets/sheet1.xml";
    entries[sheet] = strToU8(strFromU8(entries[sheet]).replace(">10290.4<", ">10290.41<"));
    await expect(parseDocument("lista.xlsx", Buffer.from(zipSync(entries)))).rejects.toThrow(/totalul blocului/);
  });

  it("respinge un sold greșit și rulaje care diferă de tabel", () => {
    const header = [
      "Extras de cont al asociației", "Perioada: 01.01.2026 – 31.01.2026",
      "Sold inițial", "Rulaj debitor", "Rulaj creditor", "Sold final",
    ];
    const table = [
      "Data", "Descriere tranzacție", "Debit (lei)", "Credit (lei)",
      "31.01.2026", "Încasare", "—", "10,00", "TOTAL", "0,00", "10,00",
    ];
    expect(() => parseBankCells([...header, "0,00", "0,00", "10,00", "10,01", ...table])).toThrow(/Soldul final/);
    expect(() => parseBankCells([...header, "0,00", "0,00", "11,00", "11,00", ...table])).toThrow(/Rulajele/);
  });

  it("respinge fișierele cu tip sau conținut incompatibil", async () => {
    await expect(parseDocument("extras.pdf", Buffer.from("invalid"))).rejects.toThrow();
    await expect(parseDocument("extras.csv", Buffer.from("invalid"))).rejects.toThrow();
  });
});
