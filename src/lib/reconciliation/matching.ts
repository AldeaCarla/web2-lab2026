import type { AppEnvironment } from "../authz";
import { stage5ApartmentLabel, stage5BankLabel } from "../imports/scope.mjs";

export type ReconciliationStatus = "reconciled" | "unreconciled" | "inapplicable";

export function reconciliationStatus(amount: bigint, association: { id: string } | null): ReconciliationStatus {
  if (amount <= BigInt(0)) return "inapplicable";
  return association ? "reconciled" : "unreconciled";
}

type Period = { periodStart: Date; periodEnd: Date };
type CandidateTransaction = {
  id: string;
  bookedAt: Date;
  amountMinor: bigint;
  description: string | null;
  reconciliation: { id: string } | null;
  statement: Period & { bankAccount: { label: string } };
};
type CandidateObligation = Period & {
  id: string;
  amountMinor: bigint;
  apartment: { label: string };
  reconciliations: { id: string }[];
};

export const monthOf = (date: Date) => date.toISOString().slice(0, 7);

function demoApartment(transaction: CandidateTransaction) {
  const { statement, description, bookedAt } = transaction;
  const month = monthOf(statement.periodStart);
  if (statement.bankAccount.label !== stage5BankLabel || !/^2026-0[1-3]$/.test(month) ||
      statement.periodStart.getUTCDate() !== 1 || monthOf(statement.periodEnd) !== month ||
      statement.periodEnd.getUTCDate() !== (month === "2026-02" ? 28 : 31) || monthOf(bookedAt) !== month) {
    return null;
  }
  const parts = /^Încasare întreținere – ap\. (0[1-9]|1[0-9]) \/ (.+)$/.exec(description ?? "");
  if (!parts || /\b(?:ap\.|apartament|ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie)\b|\b20\d{2}\b|\bap\./iu.test(parts[2])) {
    return null;
  }
  return stage5ApartmentLabel(Number(parts[1]));
}

function matchingKey(apartment: string, period: Period, amount: bigint) {
  return JSON.stringify([apartment, period.periodStart.toISOString(), period.periodEnd.toISOString(), amount.toString()]);
}

export function findExactMatches(environment: AppEnvironment, transactions: CandidateTransaction[], obligations: CandidateObligation[]) {
  if (environment !== "DEMO") return [];
  const obligationsByKey = new Map<string, CandidateObligation[]>();
  for (const obligation of obligations) {
    const key = matchingKey(obligation.apartment.label, obligation, obligation.amountMinor);
    const candidates = obligationsByKey.get(key) ?? [];
    candidates.push(obligation);
    obligationsByKey.set(key, candidates);
  }

  const transactionsByKey = new Map<string, CandidateTransaction[]>();
  for (const transaction of transactions) {
    if (reconciliationStatus(transaction.amountMinor, transaction.reconciliation) !== "unreconciled") continue;
    const apartment = demoApartment(transaction);
    if (!apartment) continue;
    const key = matchingKey(apartment, transaction.statement, transaction.amountMinor);
    const candidates = transactionsByKey.get(key) ?? [];
    candidates.push(transaction);
    transactionsByKey.set(key, candidates);
  }

  return [...transactionsByKey].flatMap(([key, transactions]) => {
    const obligations = obligationsByKey.get(key);
    if (transactions.length !== 1 || obligations?.length !== 1 || obligations[0].reconciliations.length) return [];
    return [{
      transactionId: transactions[0].id,
      obligationId: obligations[0].id,
      score: 100,
      explanation: "Apartament identificat în descriere, luna extrasului Bloc A DEMO și sumă identică. Corespondență unică.",
    }];
  });
}
