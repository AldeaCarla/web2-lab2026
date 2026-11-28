import type { BankStatement } from "./model";
import { accountCode, checkPeriod, ibanField, invalid, maxRows, money, sameHeader, strictDate, textField, zero } from "./fields";

const header = ["Tip", "Data", "Cont", "Moneda", "Suma", "Referinta", "Descriere", "Sold", "Platitor", "IBAN"];

function readRows(bytes: Buffer) {
  let source;
  try { source = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return invalid("CSV-ul trebuie să fie UTF-8."); }
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let state: "start" | "bare" | "quoted" | "closed" = "start";
  function pushCell() {
    row.push(field);
    if (row.length > header.length) invalid("Prea multe coloane în CSV.");
    field = "";
    state = "start";
  }
  function pushRow() {
    pushCell();
    records.push(row);
    row = [];
    if (records.length > maxRows + 3) invalid("Prea multe rânduri în extras.");
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (state === "quoted") {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') state = "closed";
      else field += char;
    } else if (char === ",") pushCell();
    else if (char === "\n" || (char === "\r" && source[i + 1] === "\n")) {
      if (char === "\r") i++;
      pushRow();
    } else if (char === '"' && state === "start") state = "quoted";
    else if (char === '"' || state === "closed" || char === "\r") invalid("Ghilimele sau separator CSV invalid.");
    else { field += char; state = "bare"; }
    if (field.length > 1024) invalid("Celulă CSV prea lungă.");
  }
  if (state === "quoted") invalid("Câmp CSV între ghilimele neînchis.");
  if (row.length || field || state !== "start") pushRow();
  return records;
}

export function parseBankCsv(bytes: Buffer): BankStatement {
  const [columns, open, ...data] = readRows(bytes);
  const close = data.pop();
  if (!columns || !sameHeader(columns, header) || !open || !close ||
      [open, close, ...data].some(row => row.length !== header.length)) invalid("Structură P25 CSV invalidă.");
  const [, start, rawAccount, currency] = open;
  const [, end] = close;
  if (open[0] !== "OPEN" || close[0] !== "CLOSE" || currency !== "RON" ||
      [open, close].some(row => row[2] !== rawAccount || row[3] !== currency ||
        [4, 5, 6, 8, 9].some(index => row[index] !== ""))) invalid("Sumar CSV, cont sau monedă invalidă.");
  const account = accountCode(rawAccount);
  checkPeriod(start, end);
  const rows = data.map(([type, rawDate, rowAccount, rowCurrency, rawAmount, ref, description, balance, payer, iban], index) => {
    const date = strictDate(rawDate);
    const amount = money(rawAmount);
    if (type !== "TX" || rowAccount !== rawAccount || rowCurrency !== currency ||
        date < start || date > end || amount === null || amount === zero) invalid("Rând de tranzacție CSV invalid.");
    return {
      position: index + 3, date, amount, bankId: null, reference: textField(ref, 128),
      description: textField(description, 512), payer: textField(payer, 160), iban: ibanField(iban), balance: money(balance),
    };
  });
  return { format: "csv", account, currency, start, end, opening: money(open[7]), closing: money(close[7]), rows };
}
