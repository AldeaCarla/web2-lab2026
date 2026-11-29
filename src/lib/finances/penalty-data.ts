import { createHash } from "node:crypto";
import type { AppEnvironment } from "../authz";
import type { Prisma } from "../../generated/prisma/client";
import { allocationPayments } from "../reconciliation/allocation-history";
import { estimatePenalty } from "./calculations";
import { calculatePenalty, civilDay } from "./penalties";

export const penaltyRelations = {
  penaltyAssessment: true,
  penaltyAdjustments: { orderBy: [{ recordedAt: "asc" }, { id: "asc" }] },
  reconciliations: { include: { releases: true } },
} as const satisfies Prisma.ObligationInclude;

type Obligation = Prisma.ObligationGetPayload<{ include: typeof penaltyRelations }>;

export async function loadPenaltySettings(db: Prisma.TransactionClient, environment: AppEnvironment) {
  const policies = environment === "DEMO" ? await db.penaltyPolicyVersion.findMany({
    where: { environment }, orderBy: { startsOn: "asc" },
  }) : [];
  const legacy = environment === "DEMO" ? await db.penaltySetting.findUnique({ where: { environment } }) : null;
  return { policies, legacyRate: legacy?.dailyBasisPoints ?? null };
}

type Settings = Awaited<ReturnType<typeof loadPenaltySettings>>;

export function obligationPenalty(obligation: Obligation, settings: Settings, asOf: Date) {
  const { policies, legacyRate } = settings;
  const penalty = calculatePenalty({
    amountMinor: obligation.amountMinor, dueAt: obligation.dueAt, policies,
    allocations: obligation.reconciliations, assessment: obligation.penaltyAssessment,
    adjustments: obligation.penaltyAdjustments.map(event => ({ ...event, rawNumerator: BigInt(event.rawNumerator.toFixed(0)) })),
  }, asOf);
  const historical = policies.length === 0 || civilDay(asOf) < policies[0].startsOn.toISOString().slice(0, 10)
    ? estimatePenalty(obligation.amountMinor, obligation.dueAt, legacyRate, allocationPayments(obligation.reconciliations, asOf), asOf)
    : null;
  return { ...penalty, historical };
}

export function penaltyVersion(obligation: Obligation, settings: Settings, asOf: Date) {
  const inputs = [
    civilDay(asOf), obligation.id, obligation.amountMinor, obligation.dueAt,
    obligation.penaltyAssessment?.policyId,
    settings.policies.map(({ id }) => id),
    obligation.penaltyAdjustments.map(({ id }) => id),
    obligation.reconciliations.map(({ id, releases }) => [id, releases.map(release => release.id).sort()])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  ];
  return createHash("sha256").update(JSON.stringify(inputs, (_, value) => typeof value === "bigint" ? value.toString() : value)).digest("hex");
}

export async function fixPenaltyTerms(db: Prisma.TransactionClient, obligation: Obligation, settings: Settings, asOf: Date) {
  const value = obligationPenalty(obligation, settings, asOf);
  if (!obligation.penaltyAssessment && value.terms) {
    await db.penaltyAssessment.create({
      data: { ...value.terms, obligationId: obligation.id, environment: obligation.environment },
    });
  }
  return value;
}

// All callers already hold the financial lock. Record knowledge after acquiring
// that lock, since PostgreSQL's default now() returns the transaction start.
export async function beforePenaltyAllocation(db: Prisma.TransactionClient, environment: AppEnvironment, obligationId: string) {
  const at = new Date();
  if (environment !== "DEMO") return at;
  const settings = await loadPenaltySettings(db, environment);
  if (!settings.policies.length || civilDay(at) < settings.policies[0].startsOn.toISOString().slice(0, 10)) return at;
  const obligation = await db.obligation.findUniqueOrThrow({
    where: { id_environment: { id: obligationId, environment } }, include: penaltyRelations,
  });
  await fixPenaltyTerms(db, obligation, settings, at);
  const last = obligation.penaltyAdjustments.at(-1);
  return new Date(Math.max(Date.now(), last ? +last.recordedAt + 1 : 0));
}
