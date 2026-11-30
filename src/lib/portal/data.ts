import { loadPenaltySettings, obligationPenalty, penaltyRelations } from "../finances/penalty-data";
import { allocationPayments, availableTranches } from "../reconciliation/allocation-history";
import { obligationBalance } from "../finances/calculations";
import { prisma } from "../prisma";
import { portalDate, visibleObligation, visiblePayment } from "./interval";

import type { AppEnvironment } from "../authz";

const day = (date: Date) => date.toISOString().slice(0, 10);

export async function loadMemberPortal(userId: string, now = new Date(), environment: AppEnvironment = "REAL") {
  return prisma.$transaction(async (db) => {
    const user = await db.user.findFirst({
      where: { id: userId, disabledAt: null, grants: { some: { environment, role: { code: "membru" } } } },
      select: { portalLink: { select: { memberId: true, environment: true } } },
    });
    if (!user?.portalLink || user.portalLink.environment !== environment) return null;
    const { memberId } = user.portalLink;
    const today = portalDate(day(now));
    const assignments = await db.apartmentAssignment.findMany({
      where: { environment, memberId, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gt: today } }] },
      select: { id: true, apartmentId: true, validFrom: true, validTo: true, apartment: { select: { label: true } } },
      take: 2,
    });
    if (assignments.length !== 1) return null;
    const [assignment] = assignments;
    const conflict = await db.apartmentAssignment.findFirst({
      where: {
        environment, id: { not: assignment.id },
        validFrom: assignment.validTo ? { lt: assignment.validTo } : undefined,
        AND: [
          { OR: [{ apartmentId: assignment.apartmentId }, { memberId }] },
          { OR: [{ validTo: null }, { validTo: { gt: assignment.validFrom } }] },
        ],
      },
      select: { id: true },
    });
    if (conflict) return null;
    const candidates = await db.obligation.findMany({
      where: {
        environment, apartmentId: assignment.apartmentId,
        periodStart: { gte: assignment.validFrom, lte: today },
        periodEnd: assignment.validTo ? { lt: assignment.validTo } : undefined,
      },
      select: {
        id: true, environment: true, apartmentId: true, createdAt: true, dueAt: true,
        periodStart: true, periodEnd: true, amountMinor: true,
        ...penaltyRelations,
        reconciliations: { include: { releases: true, transaction: { select: { bookedAt: true } } } },
      },
      orderBy: [{ periodStart: "desc" }, { id: "asc" }],
    });
    const obligations = candidates.filter(({ periodStart, periodEnd }) => visibleObligation(assignment, periodStart, periodEnd));
    const payments = obligations.flatMap(({ periodStart, reconciliations }) =>
      reconciliations.flatMap((allocation) => visiblePayment(assignment, allocation.transaction.bookedAt)
        ? allocationPayments([allocation], now).filter(({ bookedAt }) => visiblePayment(assignment, bookedAt))
          .map((payment) => ({ ...payment, periodStart })) : []),
    ).sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime());
    const credits = await db.transaction.findMany({
      where: {
        environment, amountMinor: { gt: BigInt(0) }, identification: { apartmentId: assignment.apartmentId },
        bookedAt: { gte: assignment.validFrom, lte: now, lt: assignment.validTo ?? undefined },
        OR: [{ wrongTransferAt: null }, { wrongTransferAt: { gt: now } }],
      },
      select: {
        amountMinor: true, bookedAt: true,
        reconciliations: { select: { amountMinor: true, effectiveAt: true, releases: { select: { amountMinor: true, effectiveAt: true } } } },
        returns: { select: { amountMinor: true, effectiveAt: true } },
      },
    });
    // The active assignment contains these booking dates and the conflict check
    // above proves there is no competing assignment on either side.
    const advance = credits.reduce((sum, credit) =>
      availableTranches(credit.amountMinor, credit.bookedAt, credit.reconciliations, credit.returns, now)
        .reduce((total, tranche) => total + tranche.amountMinor, sum), BigInt(0));
    const penaltySettings = await loadPenaltySettings(db, environment);
    return {
      apartment: assignment.apartment.label, advance,
      obligations: obligations.map(obligation => {
        const { gross, waived, remaining } = obligationPenalty(obligation, penaltySettings, now);
        return {
          periodStart: obligation.periodStart, amountMinor: obligation.amountMinor, dueAt: obligation.dueAt,
          ...obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, now)),
          penalty: { gross, waived, remaining },
        };
      }),
      payments,
    };
  }, { isolationLevel: "RepeatableRead" });
}
