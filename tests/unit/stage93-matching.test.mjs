import { expect, it } from "vitest";
import { matchPayment, repeatedPaymentIndices } from "../../src/lib/reconciliation/advanced-matching";

import { apartments, payments } from "../../fixtures/demo-stage93/matching.mjs";

it("evaluează toate cele 80 de plăți sintetice după așteptările fixate", () => {
  const counts = { correct: 0, incorrect: 0, manual: 0, unidentified: 0 };
  const repeated = repeatedPaymentIndices(payments.map(({ evidence }) => {
    const target = evidence.codes[0] ?? evidence.ibanApartmentIds[0];
    return target ? `${target}:${evidence.amountMinor}` : null;
  }));
  expect(repeated.size).toBe(6);
  for (const [index, { evidence, expected, apartmentId }] of payments.entries()) {
    const result = matchPayment({ ...evidence, repeated: repeated.has(index) }, apartments);
    expect(result.status).toBe(expected);
    if (result.status === "automatic") counts[result.apartmentId === apartmentId ? "correct" : "incorrect"]++;
    else counts[result.status]++;
  }
  expect(counts).toEqual({ correct: 64, incorrect: 0, manual: 11, unidentified: 5 });
});

it("trimite IBAN-ul comun, semnalele contradictorii și lunile multiple la verificare", () => {
  const evidence = { codes: ["1"], ibanApartmentIds: [], payerName: null, months: [], amountMinor: 20000n, repeated: false };
  expect(matchPayment({ ...evidence, ibanApartmentIds: ["1", "2"] }, apartments).status).toBe("manual");
  expect(matchPayment({ ...evidence, ibanApartmentIds: ["2"] }, apartments).status).toBe("manual");
  expect(matchPayment({ ...evidence, months: ["2026-01", "2026-02"] }, apartments).status).toBe("manual");
  expect(matchPayment({ ...evidence, months: ["2026-02"] }, apartments).status).toBe("manual");
  expect(matchPayment({ ...evidence, codes: ["1", "1"] }, apartments).score).toBe(95);
  expect(matchPayment({ ...evidence, codes: [] }, apartments).status).toBe("unidentified");
});
