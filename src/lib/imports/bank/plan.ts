import { createHash } from "node:crypto";
import { maxMoney, moveDay, zero } from "./fields";
import type { BankRow, BankStatement } from "./model";

export type CanonicalRow = Pick<BankRow, "date" | "amount" | "reference" | "bankId"> & { id: string; namespace: string | null };
export type Coverage = {
  id: string;
  start: string;
  end: string;
  opening: bigint | null;
  closing: bigint | null;
  rows: CanonicalRow[];
};
type Candidate = { id: string; matchedFingerprint: boolean; reference: string | null };
type ResultRow = { row: BankRow; status: "new" | "duplicate" | "uncertain"; existingId?: string; candidates: Candidate[]; allowNew: boolean; reason: string };
type Source = "DECLARED" | "DERIVED";
type Segment = Omit<Coverage, "id" | "rows"> & {
  positions: number[];
  openingSource: Source | null;
  closingSource: Source | null;
};
export type BankDecisions = Record<string, string>;

const sumUntil = (rows: Pick<BankRow, "date" | "amount">[], day?: string) =>
  rows.reduce((sum, row) => !day || row.date < day ? sum + row.amount : sum, zero);
const within = (segment: Pick<Coverage, "start" | "end">, day: string) => segment.start <= day && day <= segment.end;
type Bounds = Pick<Coverage, "start" | "end" | "opening" | "closing"> & { rows: Pick<BankRow, "date" | "amount">[] };
const closed = (s: Bounds) =>
  s.opening !== null && s.closing !== null && s.opening + sumUntil(s.rows) === s.closing;

export function bankFingerprint(accountId: string, row: Pick<BankRow, "date" | "amount" | "reference">) {
  return createHash("sha256").update(JSON.stringify(["p25-bank-v1", accountId, "RON", row.date, String(row.amount), row.reference])).digest("hex");
}

function normalizedReference(reference: string | null) {
  return reference?.normalize("NFC").trim().replace(/\s+/g, " ") || null;
}

type TransactionHashContext = Pick<BankStatement, "format" | "currency"> & {
  environment: "DEMO" | "REAL";
  accountId: string;
};

export function bankTransactionHash(
  context: TransactionHashContext,
  row: Pick<BankRow, "date" | "amount" | "reference" | "bankId">,
) {
  return createHash("sha256").update(JSON.stringify([
    "p25-bank-transaction-v2", context.environment, context.accountId, context.currency,
    context.format, row.date, String(row.amount), normalizedReference(row.reference), row.bankId,
  ])).digest("hex");
}

function boundary(s: Bounds, day: string) {
  if (day === s.start) return s.opening;
  if (day === moveDay(s.end, 1)) return s.closing;
  return s.opening !== null && closed(s) ? s.opening + sumUntil(s.rows, day) : null;
}

export function planBankImport(document: BankStatement, existing: Coverage[], decisions: BankDecisions = {}, accountId = document.account) {
  const errors = new Set<string>();
  const warnings = new Set<string>();
  const statements = [...existing].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  const canonical = statements.flatMap(statement => statement.rows);
  const overlap = statements.filter(statement => statement.start <= document.end && statement.end >= document.start);
  const bankIds = new Map(canonical.filter(row => row.bankId && row.namespace === document.format).map(row => [row.bankId, row]));
  const similar = new Map<string, CanonicalRow[]>();
  for (const row of canonical) {
    const key = `${row.date}:${row.amount}`;
    const group = similar.get(key) ?? [];
    group.push(row);
    similar.set(key, group);
  }

  let running = document.opening;
  let lastDate = "";
  for (const row of document.rows) {
    if (row.date < lastDate) errors.add("Tranzacțiile trebuie ordonate cronologic.");
    lastDate = row.date;
    if (running !== null) running += row.amount;
    if (row.balance !== null) {
      if (running !== null && running !== row.balance) errors.add("Diferență la un sold intermediar declarat.");
      running = row.balance;
    }
  }
  if ((running !== null && document.closing !== null && running !== document.closing) ||
      (document.opening !== null && document.closing !== null && !closed(document))) {
    errors.add("Diferență între soldurile declarate și tranzacții. Toleranța este zero bani.");
  }

  if (statements.some(statement => statement.rows.some(row => !within(statement, row.date)))) {
    errors.add("Istoricul contului conține tranzacții în afara acoperirii.");
  }

  if (statements.some((statement, index) => index > 0 && statements[index - 1].end >= statement.start)) {
    errors.add("Istoricul acestui cont conține extrase suprapuse.");
  }

  const used = new Set<string>();
  const idsInFile = new Set<string>();
  const seenNoId = new Set<string>();
  const rows: ResultRow[] = document.rows.map(row => {
    const result: ResultRow = { row, status: "new", candidates: [], allowNew: false, reason: "Tranzacție nouă." };
    const choice = decisions[String(row.position)];
    const covered = overlap.some(statement => within(statement, row.date));
    const key = `${row.date}:${row.amount}`;
    if (row.bankId && idsInFile.has(row.bankId)) errors.add("ID bancar repetat în același extras.");
    if (row.bankId) idsInFile.add(row.bankId);
    const strong = row.bankId ? bankIds.get(row.bankId) : undefined;
    if (strong) {
      if (strong.date !== row.date || strong.amount !== row.amount) errors.add("ID bancar existent cu dată sau sumă incompatibilă.");
      if (normalizedReference(strong.reference) !== normalizedReference(row.reference)) {
        errors.add("ID bancar existent cu referință incompatibilă.");
      }
      if (choice !== undefined) errors.add("Decizie manuală neaplicabilă.");
      result.status = "duplicate";
      result.existingId = strong.id;
      result.reason = "ID bancar stabil deja prezent.";
      if (used.has(strong.id)) errors.add("Aceeași tranzacție este folosită de două ori în extras.");
      used.add(strong.id);
      return result;
    }

    const candidates = (similar.get(key) ?? []).filter(candidate => !row.bankId || !candidate.bankId || candidate.namespace !== document.format)
      .map(candidate => ({ id: candidate.id, reference: candidate.reference, matchedFingerprint: bankFingerprint(accountId, candidate) === bankFingerprint(accountId, row) }))
      .sort((a, b) => Number(b.matchedFingerprint) - Number(a.matchedFingerprint) || a.id.localeCompare(b.id));
    if (candidates.length > 25) errors.add("Prea mulți candidați pentru verificare manuală în acest extras.");
    result.candidates = candidates.slice(0, 25);
    result.allowNew = !covered;
    const repeated = !row.bankId && seenNoId.has(key);
    if (!row.bankId) seenNoId.add(key);
    if (result.candidates.length || repeated) {
      result.status = "uncertain";
      result.reason = result.candidates.some(candidate => candidate.matchedFingerprint)
        ? "Amprentă identică, fără identificator stabil comun."
        : repeated ? "Mai multe apariții cu aceeași dată și sumă în document." : "Dată și sumă comune, fără identificator stabil comun.";
      if (choice === "new" && !covered) {
        result.status = "new";
        result.reason = "Confirmată manual ca tranzacție distinctă.";
      } else if (choice && result.candidates.some(candidate => candidate.id === choice) && covered) {
        result.status = "duplicate";
        result.existingId = choice;
        result.reason = "Dublură confirmată manual.";
        if (used.has(choice)) errors.add("Aceeași tranzacție este folosită de două ori în extras.");
        used.add(choice);
      } else if (choice !== undefined) errors.add("Decizie manuală nevalidă pentru acest rând.");
    } else {
      if (covered) errors.add("Tranzacție nouă într-o perioadă deja acoperită.");
      if (choice !== undefined) errors.add("Decizie manuală neaplicabilă.");
    }
    return result;
  });

  if (Object.keys(decisions).some(position => !rows.some(entry => String(entry.row.position) === position))) {
    errors.add("Decizie pentru un rând inexistent.");
  }
  const uncertain = rows.filter(row => row.status === "uncertain");
  const coveredRows = overlap.flatMap(statement => statement.rows).filter(row => within(document, row.date));
  // Even before decisions, missing source occurrences are detectable by multiplicity.
  const sourceMultiplicity = new Map<string, number>();
  for (const { row } of rows) {
    const key = `${row.date}:${row.amount}`;
    sourceMultiplicity.set(key, (sourceMultiplicity.get(key) ?? 0) + 1);
  }
  for (const row of coveredRows) {
    const key = `${row.date}:${row.amount}`, available = sourceMultiplicity.get(key) ?? 0;
    if (!available || (!uncertain.length && !used.has(row.id))) errors.add("Extrasul contrazice tranzacțiile din zona deja acoperită.");
    sourceMultiplicity.set(key, available - 1);
  }

  const endBoundary = moveDay(document.end, 1);
  const segments: Segment[] = [];
  for (let date = document.start; date < endBoundary;) {
    if (overlap.some(statement => within(statement, date))) { date = moveDay(date, 1); continue; }
    const start = date;
    do { date = moveDay(date, 1); }
    while (date < endBoundary && date.slice(0, 7) === start.slice(0, 7) && !overlap.some(statement => within(statement, date)));
    const end = moveDay(date, -1);
    const opening = boundary(document, start);
    const closing = boundary(document, date);
    if ([opening, closing].some(value => value !== null && (value > maxMoney || value < -maxMoney))) {
      errors.add("Soldul segmentului depășește intervalul acceptat.");
    }
    segments.push({
      start, end, opening, closing,
      openingSource: opening === null ? null : start === document.start ? "DECLARED" : "DERIVED",
      closingSource: closing === null ? null : date === endBoundary ? "DECLARED" : "DERIVED",
      positions: rows.filter(result => result.status === "new" && within({ start, end }, result.row.date)).map(result => result.row.position),
    });
  }

  for (const statement of overlap) {
    const start = statement.start > document.start ? statement.start : document.start;
    const end = moveDay(statement.end < document.end ? statement.end : document.end, 1);
    const compared = [start, end].map(day => [boundary(document, day), boundary(statement, day)]);
    const exact = compared.every(([a, b]) => a !== null && b !== null && a === b);
    if (compared.some(([a, b]) => a !== null && b !== null && a !== b)) errors.add("Solduri contradictorii în zona suprapusă.");
    if (!exact || !closed(document) || !closed(statement)) {
      if (segments.length) errors.add("Extinderea suprapusă nu are solduri de legătură verificabile.");
      else warnings.add("Soldurile suprapunerii nu pot fi confirmate integral.");
    }
  }

  const coverage = [...statements, ...segments].sort((a,b) => a.start.localeCompare(b.start));
  for (const [index, statement] of coverage.entries()) {
    const previous = coverage[index - 1];
    if (!previous) continue;
    if (moveDay(previous.end, 1) < statement.start) warnings.add("Există goluri între extrasele contului.");
    else if (moveDay(previous.end, 1) === statement.start) {
      const affected = segments.includes(statement as Segment) || segments.includes(previous as Segment);
      if (previous.closing === null || statement.opening === null) warnings.add("Continuitatea soldurilor nu poate fi verificată integral.");
      else if (previous.closing !== statement.opening) {
        if (affected) errors.add("Solduri contradictorii între extrase consecutive.");
        else warnings.add("Istoricul contului are solduri consecutive contradictorii.");
      }
    }
  }
  if (!closed(document)) warnings.add("Soldul declarat nu poate fi confirmat integral.");
  const counts = {
    identified: rows.length, new: rows.filter(row => row.status === "new").length,
    duplicate: rows.filter(row => row.status === "duplicate").length, uncertain: uncertain.length,
  };
  return { rows, counts, segments, confirmed: !errors.size && !warnings.size, errors: [...errors], warnings: [...warnings] };
}
