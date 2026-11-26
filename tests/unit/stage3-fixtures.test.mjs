import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const fixtureUrl = new URL("../../fixtures/demo-stage3/stage3-fixtures.json", import.meta.url);
const forbiddenPersonalFields = new Set([
  "iban",
  "cnp",
  "email",
  "phone",
  "address",
  "personalId",
]);

function collectObjects(value, objects = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectObjects(item, objects);
  } else if (value && typeof value === "object") {
    objects.push(value);
    for (const item of Object.values(value)) collectObjects(item, objects);
  }
  return objects;
}

describe("fixture-urile DEMO pentru Etapa 3", () => {
  let fixture;

  it("documentează proveniența exclusiv fictivă și mediul DEMO", async () => {
    fixture = JSON.parse(await readFile(fixtureUrl, "utf8"));

    expect(fixture.fixtureSet).toBe("P25_STAGE3_DEMO");
    expect(fixture.provenance.kind).toBe("synthetic");
    expect(fixture.provenance.containsRealData).toBe(false);
    expect(fixture.provenance.containsPersonalData).toBe(false);
    expect(fixture.foundation.environment).toBe("DEMO");
    expect(Object.values(fixture.foundation.records).flat().every((row) => row.environment === "DEMO")).toBe(true);
  });

  it("acoperă fiecare scenariu solicitat și nu include câmpuri personale reale", async () => {
    fixture ??= JSON.parse(await readFile(fixtureUrl, "utf8"));
    const scenarioIds = fixture.scenarios.map(({ id }) => id);

    expect(scenarioIds).toEqual(expect.arrayContaining([
      "membership-history",
      "monthly-obligations",
      "partial-and-multi-obligation-payment",
      "unresolved-bank-reference",
      "supplier-invoice-payments",
      "expense-correction-and-payment-reversal",
      "penalty-calculation-blocked",
    ]));

    for (const object of collectObjects(fixture)) {
      for (const key of Object.keys(object)) {
        expect(forbiddenPersonalFields.has(key)).toBe(false);
      }
    }
  });

  it("marchează explicit scenariile dependente de întrebări deschise ca ipotetice/blocate", async () => {
    fixture ??= JSON.parse(await readFile(fixtureUrl, "utf8"));
    const scenarios = Object.fromEntries(fixture.scenarios.map((scenario) => [scenario.id, scenario]));

    expect(scenarios["partial-and-multi-obligation-payment"].status).toBe("hypothetical");
    expect(scenarios["partial-and-multi-obligation-payment"].blockedBy).toEqual(
      expect.arrayContaining(["Q-004", "Q-008"]),
    );
    expect(scenarios["unresolved-bank-reference"].status).toBe("approved-review-case");
    expect(scenarios["supplier-invoice-payments"].blockedBy).toContain("Q-015");
    expect(scenarios["expense-correction-and-payment-reversal"].blockedBy).toEqual(
      expect.arrayContaining(["Q-014", "Q-015"]),
    );
    expect(scenarios["penalty-calculation-blocked"].status).toBe("blocked");
    expect(scenarios["penalty-calculation-blocked"].calculationParameters).toBeNull();
    expect(scenarios["penalty-calculation-blocked"].blockedBy).toEqual(
      expect.arrayContaining(["Q-005", "Q-006", "Q-007", "Q-014"]),
    );
  });
});
