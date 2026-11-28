export const apartments = Array.from({ length: 80 }, (_, index) => ({
  id: String(index + 1),
  code: String(index + 1),
  names: [`Locatar ${index + 1}`],
  obligations: [{ id: `obligation-${index + 1}`, month: "2026-01", remaining: BigInt(20000 + 135 * index) }],
}));

// Expectations are fixed independently of the matcher.
export const payments = apartments.map((apartment, index) => {
  const repeated = index >= 77;
  const target = repeated ? apartments[index - 42] : apartment;
  const withoutCode = index < 15;
  const partial = index >= 15 && index < 20;
  const review = partial || (index >= 35 && index < 38) || repeated;
  return {
    evidence: {
      codes: withoutCode ? [] : [target.code],
      ibanApartmentIds: withoutCode && index < 10 ? [target.id] : [],
      payerName: partial ? target.names[0] : null,
      months: [],
      amountMinor: target.obligations[0].remaining - (partial ? 5000n : 0n),
      repeated: false,
    },
    expected: index >= 10 && index < 15 ? "unidentified" : review ? "manual" : "automatic",
    apartmentId: target.id,
  };
});
