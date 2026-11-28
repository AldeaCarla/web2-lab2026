type Obligation = {
  id: string;
  month: string;
  remaining: bigint;
};

type Apartment = {
  id: string;
  code: string;
  names: readonly string[];
  obligations: readonly Obligation[];
};

type Evidence = {
  codes: readonly string[];
  ibanApartmentIds: readonly string[];
  payerName: string | null;
  months: readonly string[];
  amountMinor: bigint;
  repeated: boolean;
};

type Status = "automatic" | "manual" | "unidentified";

const normalize = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("ro-RO");

export function matchPayment(
  evidence: Evidence,
  apartments: readonly Apartment[],
  thresholds = { automatic: 95, manual: 60 },
) {
  const codes = new Set(evidence.codes.map(normalize));
  const iban = new Set(evidence.ibanApartmentIds);
  const months = [...new Set(evidence.months)];
  const payer = evidence.payerName ? normalize(evidence.payerName) : "";
  const candidates = apartments.flatMap((apartment) => {
    const explicit = codes.has(normalize(apartment.code));
    const ibanMatch = iban.has(apartment.id);
    const name = payer !== "" && apartment.names.some((value) => normalize(value) === payer);
    if (!explicit && !ibanMatch && !name) return [];
    const open = apartment.obligations.filter(({ remaining }) => remaining > BigInt(0));
    const eligible = months.length === 1 ? open.filter(({ month }) => month === months[0]) : open;
    const exact = eligible.filter(({ remaining }) => remaining === evidence.amountMinor).length === 1;
    const validMonth = months.length === 1 && eligible.length > 0;
    const rules = [
      [explicit ? 70 : 0, "Cod apartament"],
      [ibanMatch && iban.size === 1 ? 70 : 0, "IBAN unic"],
      [name ? 20 : 0, "Nume coincident"],
      [exact ? 25 : 0, "Sumă exactă"],
      [validMonth ? 10 : 0, "Lună explicită"],
    ] as const;
    return [{
      apartmentId: apartment.id,
      score: Math.min(100, rules.reduce((score, [points]) => score + points, 0)),
      explanations: rules.filter(([points]) => points > 0).map(([, label]) => label),
      strong: explicit || (ibanMatch && iban.size === 1),
      conflict: (codes.size > 0 && !explicit) || (iban.size === 1 && !ibanMatch),
      validMonth,
      name,
    }];
  }).sort((left, right) => right.score - left.score || left.apartmentId.localeCompare(right.apartmentId));
  const best = candidates[0];
  const eligible = candidates.filter(({ strong, conflict, score }) => strong && !conflict && score >= thresholds.automatic);
  const reasons = [
    ...(codes.size > 1 ? ["Mai multe coduri de apartament"] : []),
    ...(iban.size > 1 ? ["IBAN comun"] : []),
    ...(best?.conflict || (codes.size > 0 && iban.size === 1 && !candidates.some(({ conflict }) => !conflict))
      ? ["Identificatori contradictorii"] : []),
    ...(months.length > 1 || (months.length === 1 && !best?.validMonth) ? ["Lună neaplicabilă sau ambiguă"] : []),
    ...(evidence.repeated ? ["Transfer repetat pentru aceeași obligație"] : []),
    ...(best?.strong && !best.name && candidates.some((candidate) => candidate.apartmentId !== best.apartmentId && candidate.name) ? ["Numele indică alt apartament"] : []),
    ...(eligible.length > 1 || (best && candidates[1]?.score === best.score) ? ["Mai mulți candidați"] : []),
  ];
  let status: Status = "unidentified";
  if (best && reasons.length === 0 && eligible.length === 1 && eligible[0] === best) status = "automatic";
  else if (reasons.length > 0 || (best && best.score >= thresholds.manual)) status = "manual";
  return {
    status,
    apartmentId: status === "automatic" ? best.apartmentId : null,
    score: best?.score ?? 0,
    candidates,
    reasons,
  };
}

export function repeatedPaymentIndices(keys: readonly (string | null)[]) {
  const counts = new Map<string, number>();
  for (const key of keys) if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
  return new Set(keys.flatMap((key, index) => key !== null && (counts.get(key) ?? 0) > 1 ? [index] : []));
}

export function paymentReference(reference: string | null, description: string | null) {
  const values = [reference, description].filter(Boolean).join(" ");
  const codes = [...values.matchAll(/\b(?:ap(?:artament)?\.?)[\s:#-]+([\p{L}\d-]+)/giu)].map((match) =>
    match[1].replace(/^0+(?=\d+$)/, ""));
  const months = [...values.matchAll(/(?<!\d)([1-9]\d{3}-(?:0[1-9]|1[0-2]))(?![\d-])/g)].map((match) => match[1]);
  const romanianMonths = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];
  const names = new RegExp(`\\b(${romanianMonths.join("|")})\\s+(20\\d{2})\\b`, "giu");
  for (const [, name, year] of values.matchAll(names)) {
    months.push(year + "-" + String(romanianMonths.indexOf(name.toLowerCase()) + 1).padStart(2, "0"));
  }
  return { codes: [...new Set(codes)], months: [...new Set(months)] };
}
