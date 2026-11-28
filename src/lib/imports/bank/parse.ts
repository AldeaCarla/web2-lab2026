import { ImportValidationError, maxDocumentBytes } from "../parse";
import { parseBankCsv } from "./csv";
import type { BankFormat } from "./model";
import { parseBankXlsx } from "./xlsx";

const parsers = { csv: parseBankCsv, xlsx: parseBankXlsx };

export function parseBankStatement(format: BankFormat, bytes: Buffer) {
  if (!bytes.length || bytes.length > maxDocumentBytes) throw new ImportValidationError("Dimensiune extras invalidă.");
  try { return parsers[format](bytes); }
  catch (error) {
    if (error instanceof ImportValidationError) throw error;
    throw new ImportValidationError("Structura fișierului bancar este invalidă.");
  }
}
