import { strFromU8, unzipSync } from "fflate";
import { XMLParser } from "fast-xml-parser";

export class ImportValidationError extends Error {}

export const maxDocumentBytes = 1024 * 1024;
const zero = BigInt(0);

type Movement = { date: string; description: string; amount: bigint };
type Period = { start: string; end: string };
type Statement = Period & { opening: bigint; closing: bigint };
export type ImportDocument =
  | (Period & { kind: "MAINTENANCE"; rows: { apartment: number; amount: bigint }[] })
  | (Statement & { kind: "ASSOCIATION"; rows: Movement[] })
  | (Statement & { kind: "RESIDENT"; apartment: number; date: string; amount: bigint });

const months = ["ianuarie", "februarie", "martie"];

function period(month: number): Period {
  if (month < 1 || month > 3 || !Number.isInteger(month)) {
    throw new ImportValidationError("Perioada trebuie să fie ianuarie–martie 2026.");
  }
  const prefix = `2026-0${month}-`;
  return { start: prefix + "01", end: prefix + (month === 2 ? "28" : "31") };
}

function bankAmount(value: string) {
  if (value === "—") return zero;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(value)) {
    throw new ImportValidationError("Sumă bancară invalidă.");
  }
  const digits = value.replace(/[.,]/g, "");
  if (digits.length > 17) throw new ImportValidationError("Sumă bancară prea mare.");
  return BigInt(digits);
}

function excelAmount(value: string, address: string, grandTotal = false) {
  const parts = /^(\d{1,15})(?:\.(\d+))?$/.exec(value);
  if (!parts || (!grandTotal && (parts[2]?.length ?? 0) > 2)) {
    throw new ImportValidationError(`Sumă Excel invalidă în celula ${address}.`);
  }
  const decimals = (parts[2] ?? "").padEnd(3, "0");
  const minor = BigInt(parts[1]) * BigInt(100) + BigInt(decimals.slice(0, 2)) + (decimals[2] >= "5" ? BigInt(1) : zero);
  if (minor <= zero) throw new ImportValidationError(`Suma trebuie să fie pozitivă în celula ${address}.`);
  return minor;
}

type ExcelCell = { "@_r": string; v?: string };
type ExcelSheet = { "@_name": string; "@_id": string };
type ExcelRelationship = { "@_Id": string; "@_Target": string };

function parseMaintenance(bytes: Buffer): ImportDocument {
  const paths = ["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml"];
  const entries = unzipSync(bytes, {
    filter: ({ name, originalSize }) => paths.includes(name) && originalSize <= maxDocumentBytes,
  });
  if (paths.some((path) => !entries[path])) {
    throw new ImportValidationError("Lipsesc părți obligatorii ale listei Excel.");
  }
  const xml = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: false,
    isArray: (name) => ["sheet", "Relationship", "row", "c"].includes(name),
  });
  const read = (path: string) => xml.parse(strFromU8(entries[path]));
  const sheets: ExcelSheet[] = read(paths[0]).workbook?.sheets?.sheet ?? [];
  const relations: ExcelRelationship[] = read(paths[1]).Relationships?.Relationship ?? [];
  const worksheetPath = relations.find((relation) => relation["@_Id"] === sheets[0]?.["@_id"])?.["@_Target"];
  if (sheets.length !== 1 || !["/xl/worksheets/sheet1.xml", "worksheets/sheet1.xml"].includes(worksheetPath ?? "")) {
    throw new ImportValidationError("Lista de întreținere trebuie să aibă o singură foaie în structura didactică.");
  }
  const rows: { c?: ExcelCell[] }[] = read(paths[2]).worksheet?.sheetData?.row ?? [];
  const cells = new Map(rows.flatMap((row) => (row.c ?? []).map((cell) => [cell["@_r"], cell.v] as const)));
  const cell = (address: string) => cells.get(address) ?? "";
  if (cell("A1") !== "ASOCIAȚIA DE PROPRIETARI – BLOC A (FICTIV)" ||
      cell("B5") !== "Nr. ap." || cell("N5") !== "Total (lei)" || cell("A26") !== "TOTAL BLOC") {
    throw new ImportValidationError("Structura listei de întreținere este diferită de modelul didactic.");
  }
  const title = /^TABEL ÎNTREȚINERE – (\S+) 2026$/i.exec(cell("A3"));
  const dates = period(months.indexOf(title?.[1].toLowerCase() ?? "") + 1);
  if (sheets[0]["@_name"].toLowerCase() !== title?.[1].toLowerCase()) {
    throw new ImportValidationError("Luna din foaie diferă de antet.");
  }
  const obligations = Array.from({ length: 19 }, (_, index) => {
    const row = index + 7;
    const apartment = Number(cell(`B${row}`));
    if (!/^(?:[1-9]|1[0-9])$/.test(cell(`B${row}`)) || !cell(`A${row}`).trim()) {
      throw new ImportValidationError(`Apartament sau locatar invalid la rândul ${row}.`);
    }
    return { apartment, amount: excelAmount(cell(`N${row}`), `N${row}`) };
  });
  if (new Set(obligations.map((row) => row.apartment)).size !== 19 ||
      obligations.reduce((sum, row) => sum + row.amount, zero) !== excelAmount(cell("N26"), "N26", true)) {
    throw new ImportValidationError("Apartamentele sau totalul blocului nu corespund listei.");
  }
  return { ...dates, kind: "MAINTENANCE", rows: obligations };
}

function bankDate(value: string, dates: Period) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  const date = match && `${match[3]}-${match[2]}-${match[1]}`;
  if (!date || date < dates.start || date > dates.end) {
    throw new ImportValidationError("Data tranzacției este în afara perioadei extrasului.");
  }
  return date;
}

async function parseBankPdf(bytes: Buffer): Promise<ImportDocument> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: true, useSystemFonts: true });
  let cells: string[];
  try {
    const pdf = await task.promise;
    if (pdf.numPages !== 1) throw new ImportValidationError("Modelul didactic are o singură pagină.");
    const content = await (await pdf.getPage(1)).getTextContent();
    cells = content.items.flatMap((item) => "str" in item && item.str.trim() ? [item.str.trim().normalize("NFC")] : []);
  } finally {
    await task.destroy();
  }

  return parseBankCells(cells);
}

export function parseBankCells(cells: string[]): ImportDocument {
  const title = cells[0];
  if (title !== "Extras de cont al asociației" && title !== "Extras de cont curent") {
    throw new ImportValidationError("Tip de extras PDF necunoscut.");
  }
  const header = /Perioada: (01\.(\d{2})\.2026) – (\d{2}\.\d{2}\.2026)/.exec(cells.join(" "));
  const dates = period(Number(header?.[2]));
  if (!header || bankDate(header[1], dates) !== dates.start || bankDate(header[3], dates) !== dates.end) {
    throw new ImportValidationError("Extrasul trebuie să acopere o lună întreagă.");
  }

  const balanceIndex = cells.indexOf("Sold inițial");
  if (balanceIndex < 0 || cells.slice(balanceIndex + 1, balanceIndex + 4).join("|") !== "Rulaj debitor|Rulaj creditor|Sold final") {
    throw new ImportValidationError("Lipsesc câmpurile de sold și rulaj.");
  }
  const [opening, debit, credit, closing] = cells.slice(balanceIndex + 4, balanceIndex + 8).map(bankAmount);
  if (closing === undefined || opening + credit - debit !== closing) {
    throw new ImportValidationError("Soldul final nu corespunde sumelor din extras.");
  }
  const first = cells.indexOf("Credit (lei)") + 1;
  if (!first || cells[first - 2] !== "Debit (lei)") throw new ImportValidationError("Lipsesc coloanele bancare.");

  if (title === "Extras de cont curent") {
    const apartment = /^Apartament (\d+), Bloc A$/.exec(cells.find((cell) => cell.startsWith("Apartament ")) ?? "");
    const number = Number(apartment?.[1]);
    const rows = cells.slice(first, cells.findIndex((cell, index) => index > first && cell.startsWith("Sold final:")));
    const detail = rows.slice(1, -2).join(" ");
    const closingLine = cells[first + rows.length];
    if (!apartment || number < 1 || number > 19 || !cells.includes("Valuta: RON") ||
        !detail.endsWith(`Întreținere ${months[Number(header[2]) - 1]} 2026, ap. ${number}`) ||
        rows.filter((cell) => /^\d{2}\.\d{2}\.\d{4}$/.test(cell)).length !== 1 ||
        debit <= zero || credit !== zero || bankAmount(rows.at(-2) ?? "") !== debit || bankAmount(rows.at(-1) ?? "") !== credit ||
        !closingLine?.startsWith("Sold final: ") || bankAmount(closingLine.slice(12).replace(/ lei$/, "")) !== closing) {
      throw new ImportValidationError("Datele plății din extrasul locatarului nu corespund sumarului.");
    }
    return { ...dates, kind: "RESIDENT", apartment: number, date: bankDate(rows[0], dates), amount: debit, opening, closing };
  }

  const last = cells.indexOf("TOTAL", first);
  if (last <= first || (last - first) % 4 !== 0) throw new ImportValidationError("Tabelul extrasului asociației este incomplet.");
  const rows: Movement[] = [];
  let debitSum = zero;
  let creditSum = zero;
  for (let index = first; index < last; index += 4) {
    const [date, description, debitCell, creditCell] = cells.slice(index, index + 4);
    const out = bankAmount(debitCell);
    const incoming = bankAmount(creditCell);
    if (!description || (out > zero) === (incoming > zero)) throw new ImportValidationError("Rând de tranzacție invalid.");
    debitSum += out;
    creditSum += incoming;
    rows.push({ date: bankDate(date, dates), description, amount: incoming - out });
  }
  if (debitSum !== debit || creditSum !== credit ||
      bankAmount(cells[last + 1]) !== debit || bankAmount(cells[last + 2]) !== credit) {
    throw new ImportValidationError("Rulajele nu corespund tranzacțiilor din tabel.");
  }
  return { ...dates, kind: "ASSOCIATION", rows, opening, closing };
}

export async function parseDocument(name: string, bytes: Buffer): Promise<ImportDocument> {
  if (bytes.length === 0 || bytes.length > maxDocumentBytes) throw new ImportValidationError("Fișierul trebuie să aibă cel mult 1 MiB.");
  if (/\.xlsx$/i.test(name) && bytes.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]))) {
    return parseMaintenance(bytes);
  }
  if (/\.pdf$/i.test(name) && bytes.subarray(0, 5).toString() === "%PDF-") return parseBankPdf(bytes);
  throw new ImportValidationError("Alege un fișier Excel (.xlsx) sau PDF (.pdf) conform modelului didactic.");
}
