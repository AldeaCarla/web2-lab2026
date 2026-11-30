import { lockFinancialEnvironment } from "../reconciliation/lock";
import type { Prisma } from "../../generated/prisma/client";
import { lockAdminChanges } from "../account-management";
import { writeAudit } from "../audit";
import { prisma } from "../prisma";
import { portalDate } from "./interval";
import { revokePortalLink } from "./link";

import type { AppEnvironment } from "../authz";
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

async function administrator(db: Prisma.TransactionClient, actorId: string, environment: AppEnvironment) {
  await lockAdminChanges(db);
  await lockFinancialEnvironment(db, environment);
  const actor = await db.user.findFirst({
    where: { id: actorId, disabledAt: null, grants: { some: { environment, role: { code: "administrator" } } } },
    select: { id: true },
  });
  if (!actor) throw new Error("Acces interzis.");
}

export async function updatePortalAssignment(actorId: string, input: {
  userId: string;
  memberId: string;
  apartmentId: string;
  validFrom: string;
  replace: boolean;
}, environment: AppEnvironment = "REAL") {
  const { userId, memberId, apartmentId, replace } = input;
  if (!uuid.test(userId) || !uuid.test(apartmentId) || (memberId && !uuid.test(memberId))) throw new Error("Asociere invalidă.");
  const validFrom = portalDate(input.validFrom);
  return prisma.$transaction(async (db) => {
    await administrator(db, actorId, environment);
    const user = await db.user.findFirst({
      where: { id: userId, disabledAt: null, grants: { some: { environment, role: { code: "membru" } } } },
      select: { displayName: true, portalLink: true },
    });
    if (!user) throw new Error(`Contul nu are rolul de membru ${environment}.`);
    const apartment = await db.apartment.findUnique({ where: { id_environment: { id: apartmentId, environment } } });
    if (!apartment) throw new Error("Apartament indisponibil în acest mediu.");
    if (user.portalLink && (user.portalLink.environment !== environment || user.portalLink.memberId !== memberId)) throw new Error("Revocă mai întâi legătura existentă.");
    const member = memberId
      ? await db.member.findUnique({ where: { id_environment: { id: memberId, environment } }, include: { portalLink: true } })
      : null;
    if (memberId && !member) throw new Error("Membru indisponibil în acest mediu.");
    if (member?.portalLink && member.portalLink.userId !== userId) throw new Error("Membrul este deja asociat altui cont.");
    if (!member && !user.displayName?.trim()) throw new Error("Contul trebuie să aibă un nume pentru a crea membrul.");
    const ownerId = member?.id ?? (await db.member.create({ data: { environment, displayName: user.displayName!.trim() } })).id;

    const overlaps = await db.apartmentAssignment.findMany({
      where: { environment, AND: [
        { OR: [{ apartmentId }, { memberId: ownerId }] },
        { OR: [{ validTo: null }, { validTo: { gt: validFrom } }] },
      ] },
    });
    const existing = overlaps.find((row) => row.memberId === ownerId && row.apartmentId === apartmentId
      && row.validFrom.getTime() === validFrom.getTime() && overlaps.length === 1);
    if (!existing && overlaps.length) {
      if (!replace || overlaps.some((row) => row.validFrom >= validFrom)
        || overlaps.filter((row) => row.apartmentId === apartmentId).length > 1
        || overlaps.filter((row) => row.memberId === ownerId).length > 1) {
        throw new Error("Perioada se suprapune cu o altă atribuire.");
      }
      await db.apartmentAssignment.updateMany({
        where: { environment, id: { in: overlaps.map(({ id }) => id) } }, data: { validTo: validFrom },
      });
    }
    const assignment = existing ?? await db.apartmentAssignment.create({
      data: { environment, apartmentId, memberId: ownerId, validFrom },
    });
    if (!user.portalLink) await db.portalMemberLink.create({ data: { userId, memberId: ownerId, environment } });
    await writeAudit(db, actorId, environment, "member.linked", {
      memberId: ownerId, apartmentId, assignmentId: assignment.id,
      validFrom: assignment.validFrom.toISOString().slice(0, 10),
      closedAssignments: existing ? [] : overlaps.map(({ id }) => id),
    }, userId);
  });
}

export async function removePortalAccess(actorId: string, userId: string, environment: AppEnvironment = "REAL") {
  if (!uuid.test(userId)) throw new Error("Cont invalid.");
  return prisma.$transaction(async (db) => {
    await administrator(db, actorId, environment);
    const link = await db.portalMemberLink.findUnique({ where: { userId } });
    if (link?.environment !== environment) throw new Error("Acces indisponibil în acest mediu.");
    await revokePortalLink(db, actorId, userId);
  });
}

export async function endPortalAssignment(actorId: string, userId: string, assignmentId: string, date: string, environment: AppEnvironment = "REAL") {
  if (!uuid.test(userId) || !uuid.test(assignmentId)) throw new Error("Atribuire invalidă.");
  const validTo = portalDate(date);
  return prisma.$transaction(async (db) => {
    await administrator(db, actorId, environment);
    const link = await db.portalMemberLink.findUnique({ where: { userId } });
    if (link?.environment !== environment) throw new Error("Contul nu are o legătură activă.");
    const result = await db.apartmentAssignment.updateMany({
      where: { id: assignmentId, environment, memberId: link.memberId, validFrom: { lt: validTo },
        OR: [{ validTo: null }, { validTo: { gt: validTo } }] },
      data: { validTo },
    });
    if (!result.count) throw new Error("Data trebuie să scurteze perioada unei atribuiri existente.");
    await writeAudit(db, actorId, environment, "assignment.ended", { memberId: link.memberId, assignmentId, validTo: date }, userId);
  });
}
