import { civilDay } from "../finances/penalties";

export function dueNotice(dueAt: Date | null, remaining: bigint, now: Date) {
  if (!dueAt || remaining <= BigInt(0)) return null;
  const day = Date.parse(dueAt.toISOString().slice(0, 10));
  const days = (day - Date.parse(civilDay(now))) / 86_400_000;
  if (days < 0) return "Scadență depășită";
  if (days === 0) return "Scadentă astăzi";
  return days <= 7 ? "Scadență apropiată" : null;
}
