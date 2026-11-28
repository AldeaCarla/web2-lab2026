import { ImportValidationError } from "../parse";

export const zero = BigInt(0);
export const dayMs = 86_400_000;
export const maxRows = 2000;
export const maxMoney = BigInt("9223372036854775807");

export function invalid(message: string): never {
  throw new ImportValidationError(message);
}
export function strictDate(value: string) {
  if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(value)) invalid("Dată ISO invalidă.");
  const time = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(time) || toDay(time) !== value) invalid("Dată calendaristică invalidă.");
  return value;
}
export function toDay(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}
export function numericDay(value: string) {
  return Date.parse(value + "T00:00:00Z");
}
export function moveDay(value: string, offset: number) {
  return toDay(numericDay(value) + offset * dayMs);
}
export function textField(value: string, limit: number) {
  const normalized = value.trim().normalize("NFC");
  if (normalized.length > limit || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(normalized)) {
    invalid("Câmp text invalid sau prea lung.");
  }
  return normalized || null;
}
export function ibanField(value: string) {
  const iban = textField(value, 42)?.replaceAll(" ", "").toUpperCase() ?? null;
  if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) invalid("Structură IBAN invalidă.");
  return iban;
}
export function money(value: string) {
  if (!value) return null;
  if (!/^-?(?:0|[1-9]\d{0,16})\.\d{2}$/.test(value)) invalid("Sumă invalidă. Folosește două zecimale și punct.");
  const amount = BigInt(value.replace(".", ""));
  if (amount > maxMoney || amount < -maxMoney) invalid("Sumă în afara intervalului acceptat.");
  return amount;
}
export function accountCode(value: string) {
  if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(value)) invalid("Cod de cont invalid.");
  return value;
}
export function checkPeriod(start: string, end: string) {
  strictDate(start);
  strictDate(end);
  const days = (numericDay(end) - numericDay(start)) / dayMs;
  if (days < 0 || days >= 366) invalid("Perioada extrasului trebuie să cuprindă cel mult 366 de zile.");
}
export function sameHeader(actual: readonly string[], expected: readonly string[]) {
  return actual.length === expected.length && expected.every((cell, i) => cell === actual[i]);
}
