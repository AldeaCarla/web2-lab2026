type Assignment = { validFrom: Date; validTo: Date | null };

export function visiblePayment({ validFrom, validTo }: Assignment, date: Date) {
  return date >= validFrom && (validTo === null || date < validTo);
}

export function visibleObligation(assignment: Assignment, start: Date, end: Date) {
  const first = new Date(start);
  first.setUTCDate(1);
  const last = new Date(end);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return visiblePayment(assignment, first) && visiblePayment(assignment, last);
}

export function portalDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) throw new Error("Dată invalidă.");
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error("Dată invalidă.");
  return date;
}
