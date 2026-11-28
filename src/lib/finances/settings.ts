import { lockFinancialEnvironment } from "../reconciliation/lock";
import { lockAdminChanges } from "../account-management";
import { writeAudit } from "../audit";
import { prisma } from "../prisma";
import type { Prisma } from "../../generated/prisma/client";

const environment = "DEMO";

async function assertAdministrator(db: Prisma.TransactionClient, actorId: string) {
  await lockAdminChanges(db);
  await lockFinancialEnvironment(db, environment);
  const actor = await db.user.findFirst({
    where: { id: actorId, disabledAt: null, grants: { some: { environment, role: { code: "administrator" } } } },
    select: { id: true },
  });
  if (!actor) throw new Error("Acces interzis.");
}

export async function setDemoPenaltyRate(actorId: string, rate: number | null) {
  await prisma.$transaction(async (db) => {
    await assertAdministrator(db, actorId);
    const previous = await db.penaltySetting.findUnique({ where: { environment } });
    if (rate === null) await db.penaltySetting.deleteMany({ where: { environment } });
    else await db.penaltySetting.upsert({
      where: { environment }, create: { environment, dailyBasisPoints: rate }, update: { dailyBasisPoints: rate },
    });
    await writeAudit(db, actorId, environment, "penalty.rate.changed", { previous: previous?.dailyBasisPoints ?? null, next: rate });
  });
}

export async function setDemoDueDate(actorId: string, id: string, dueAt: Date | null) {
  return prisma.$transaction(async (db) => {
    await assertAdministrator(db, actorId);
    const previous = await db.obligation.findUnique({ where: { id_environment: { id, environment } }, select: { dueAt: true } });
    if (!previous) return false;
    await db.obligation.update({ where: { id_environment: { id, environment } }, data: { dueAt } });
    await writeAudit(db, actorId, environment, "penalty.dueDate.changed", {
      obligationId: id, previous: previous.dueAt?.toISOString().slice(0, 10) ?? null, next: dueAt?.toISOString().slice(0, 10) ?? null,
    });
    return true;
  });
}
