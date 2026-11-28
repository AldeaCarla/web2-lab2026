import { unzipSync } from "fflate";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { BankStatement } from "./model";
import { accountCode, checkPeriod, ibanField, invalid, maxRows, money, sameHeader, strictDate, textField, zero } from "./fields";

const workbook = "xl/workbook.xml";
const relationships = "xl/_rels/workbook.xml.rels";
const metadata = "xl/worksheets/sheet1.xml";
const transactions = "xl/worksheets/sheet2.xml";
const shared = "xl/sharedStrings.xml";
const rootRelationships = "_rels/.rels";
const contentTypes = "[Content_Types].xml";
const allowed = [workbook, relationships, metadata, transactions, shared, rootRelationships, contentTypes];
const packageParts = new Set([...allowed, "docProps/app.xml", "docProps/core.xml", "xl/styles.xml", "xl/theme/theme1.xml"]);
const limit = 2 * 1024 * 1024;
const columns = ["Data", "Debit", "Credit", "Referinta", "ID bancar", "Descriere", "Platitor", "IBAN", "Sold"];

type Cell = { "@_r"?: string; "@_t"?: string; v?: string; is?: { t?: string }; f?: unknown };
type Row = { "@_r"?: string; c?: Cell[] };

export function parseBankXlsx(bytes: Buffer): BankStatement {
  const names = new Set<string>();
  let expanded = 0;
  const entries = unzipSync(bytes, { filter(entry) {
    if (names.has(entry.name) || names.size >= 32 || entry.name.includes("..") || entry.name.includes("\\") ||
        !packageParts.has(entry.name)) invalid("Arhivă XLSX neacceptată.");
    names.add(entry.name);
    expanded += entry.originalSize;
    if (expanded > limit) invalid("Arhiva XLSX este prea mare după decomprimare.");
    return allowed.includes(entry.name);
  } });
  if ([workbook, relationships, metadata, transactions, rootRelationships, contentTypes].some(name => !entries[name])) invalid("Lipsesc părți XLSX obligatorii.");
  const xml = new XMLParser({
    ignoreAttributes: false, removeNSPrefix: true, trimValues: false, parseTagValue: false, processEntities: true,
    isArray: name => ["sheet", "Relationship", "row", "c", "si", "Override"].includes(name),
  });
  const read = (name: string) => {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(entries[name]);
    if (/<!DOCTYPE|<!ENTITY|<\s*(?:\w+:)?(?:f|externalReference|externalReferences)(?:[\s/>])/i.test(source) ||
        XMLValidator.validate(source) !== true) invalid("XML invalid, formulă sau legătură externă în XLSX.");
    return xml.parse(source);
  };
  const roots: { "@_TargetMode"?: string; "@_Type"?: string; "@_Target"?: string }[] =
    read(rootRelationships).Relationships?.Relationship ?? [];
  const office = roots.filter(rel => rel["@_Type"]?.endsWith("/officeDocument"));
  if (roots.some(rel => rel["@_TargetMode"] === "External") || office.length !== 1 ||
      !["xl/workbook.xml", "/xl/workbook.xml"].includes(office[0]["@_Target"] ?? "")) invalid("Relații de pachet XLSX invalide.");
  const types: { "@_PartName"?: string; "@_ContentType"?: string }[] = read(contentTypes).Types?.Override ?? [];
  if (!types.some(part => part["@_PartName"] === "/xl/workbook.xml" &&
      part["@_ContentType"] === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml")) {
    invalid("Tipul registrului nu este XLSX.");
  }
  const sheets: { "@_name": string; "@_id": string }[] = read(workbook).workbook?.sheets?.sheet ?? [];
  const rels: { "@_Id": string; "@_Target": string; "@_TargetMode"?: string }[] = read(relationships).Relationships?.Relationship ?? [];
  if (!sameHeader(sheets.map(sheet => sheet["@_name"]), ["Extras", "Tranzacții"]) ||
      new Set(rels.map(rel => rel["@_Id"])).size !== rels.length ||
      rels.some(rel => rel["@_TargetMode"] === "External") || sheets.some((sheet, index) => {
        const target = rels.find(rel => rel["@_Id"] === sheet["@_id"])?.["@_Target"];
        return target !== `worksheets/sheet${index + 1}.xml` && target !== `/xl/worksheets/sheet${index + 1}.xml`;
      })) invalid("Foile XLSX nu corespund formatului P25.");
  const strings: { t?: string }[] = entries[shared] ? read(shared).sst?.si ?? [] : [];
  if (strings.length > maxRows * columns.length) invalid("Prea multe șiruri XLSX.");
  function sheet(name: string, width: number, numeric: (row: number, col: number) => boolean) {
    const rows: Row[] = read(name).worksheet?.sheetData?.row ?? [];
    if (rows.length > maxRows + 1) invalid("Prea multe rânduri în XLSX.");
    return rows.map((row, index) => {
      if (row["@_r"] !== String(index + 1)) invalid("Rând XLSX lipsă sau repetat.");
      const data: string[] = Array(width).fill("");
      const seen = new Set<number>();
      for (const cell of row.c ?? []) {
        const address = /^([A-I])([1-9]\d*)$/.exec(cell["@_r"] ?? "");
        if (!address || Number(address[2]) !== index + 1 || cell.f !== undefined) invalid("Celulă XLSX neacceptată.");
        const col = address[1].charCodeAt(0) - 65;
        if (col >= width || seen.has(col)) invalid("Coloană XLSX invalidă sau repetată.");
        seen.add(col);
        const type = cell["@_t"];
        if ((!type || type === "n") && cell.v !== undefined && !numeric(index, col)) invalid("Datele și identificatorii XLSX trebuie să fie text.");
        const value = type === "inlineStr" ? cell.is?.t : type === "s" && /^\d+$/.test(cell.v ?? "") ? strings[Number(cell.v)]?.t : cell.v;
        if ((type && !["inlineStr", "s", "n"].includes(type)) ||
            ((type === "s" || type === "inlineStr") && typeof value !== "string") ||
            (value !== undefined && (typeof value !== "string" || value.length > 1024))) invalid("Tip de celulă XLSX neacceptat.");
        data[col] = value ?? "";
      }
      return data;
    });
  }
  const meta = sheet(metadata, 2, (row, col) => row >= 5 && col === 1);
  if (!sameHeader(meta.map(row => row[0]), ["Profil", "Cont", "Moneda", "Inceput", "Sfarsit", "Sold initial", "Sold final"]) ||
      meta[0][1] !== "P25-XLSX-1" || meta[2][1] !== "RON") invalid("Metadate P25 XLSX invalide.");
  const start = meta[3][1], end = meta[4][1];
  checkPeriod(start, end);
  const [header, ...data] = sheet(transactions, columns.length, (row, col) => row > 0 && [1, 2, 8].includes(col));
  if (!header || !sameHeader(header, columns)) invalid("Antetul tranzacțiilor XLSX este invalid.");
  const rows = data.map(([rawDate, debitText, creditText, reference, id, description, payer, iban, balance], index) => {
    const date = strictDate(rawDate);
    const debit = money(debitText) ?? zero, credit = money(creditText) ?? zero;
    if (date < start || date > end || debit < zero || credit < zero || (debit === zero) === (credit === zero)) {
      invalid("Rând XLSX invalid. Completează exact un debit sau un credit pozitiv.");
    }
    const bankId = textField(id, 128);
    if (bankId && !/^[A-Za-z0-9_.:-]+$/.test(bankId)) invalid("ID bancar invalid.");
    return {
      position: index + 2, date, amount: credit - debit, bankId, reference: textField(reference, 128),
      description: textField(description, 512), payer: textField(payer, 160), iban: ibanField(iban), balance: money(balance),
    };
  });
  return { format: "xlsx", account: accountCode(meta[1][1]), currency: "RON", start, end,
    opening: money(meta[5][1]), closing: money(meta[6][1]), rows };
}
