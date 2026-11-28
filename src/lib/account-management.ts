import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "./prisma";
import type { Prisma } from "../generated/prisma/client";
import { canAddAdministrator, canRemoveAdministrator, environmentsForRole, isInvitationUsable } from "./auth-policy";
import { writeAudit } from "./audit";
import { revokePortalLink } from "./portal/link";

const ROLES = ["administrator", "casier", "membru"] as const;
type RoleCode = (typeof ROLES)[number];
const LOCK_ID = 2504;

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function lockAdminChanges(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_ID})`;
}

async function activeAdministratorCount(tx: Prisma.TransactionClient) {
  return tx.user.count({
    where: {
      disabledAt: null,
      grants: { some: { role: { code: "administrator" } } },
    },
  });
}

export async function createInvitation(actorId: string, emailInput: string, roleCode: string) {
  if (!ROLES.includes(roleCode as RoleCode)) throw new Error("Rol invalid.");
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Adresă de e-mail invalidă.");
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const actor = await tx.user.findUnique({ where: { id: actorId }, include: { grants: { include: { role: true } } } });
    if (!actor || actor.disabledAt || !actor.grants.some((g) => g.environment === "REAL" && g.role.code === "administrator")) throw new Error("Acces interzis.");
    if (await tx.user.findUnique({ where: { email } })) throw new Error("Există deja un cont pentru acest e-mail.");
    const invitation = await tx.invitation.create({ data: {
      email, roleCode, tokenHash: tokenHash(token), invitedBy: actorId,
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
    } });
    await writeAudit(tx, actorId, "GLOBAL", "invitation.created", { invitationId: invitation.id, roleCode });
  });
  return { token, expiresInHours: 48 };
}

export async function acceptInvitation(token: string, name: string, password: string) {
  if (token.length < 32 || password.length < 8 || password.length > 128) throw new Error("Invitație sau parolă invalidă.");
  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const invite = await tx.invitation.findUnique({ where: { tokenHash: tokenHash(token) } });
    if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date()) throw new Error("Invitația este invalidă, expirată sau deja utilizată.");
    if (!isInvitationUsable(invite, new Date())) throw new Error("Invitația este invalidă, expirată sau deja utilizată.");
    if (invite.roleCode === "administrator" && !canAddAdministrator(await activeAdministratorCount(tx))) throw new Error("Sunt deja doi administratori activi.");
    const userId = randomUUID();
    await tx.user.create({ data: { id: userId, email: invite.email, displayName: name.trim(), emailVerified: false } });
    await tx.account.create({ data: { id: randomUUID(), accountId: userId, providerId: "credential", userId, password: await hashPassword(password) } });
    const role = await tx.role.findUnique({ where: { code: invite.roleCode } });
    if (!role) throw new Error("Rolurile de bază nu sunt inițializate.");
    const environments = environmentsForRole(invite.roleCode as RoleCode);
    for (const environment of environments) {
      await tx.userRole.create({ data: { userId, roleId: role.id, environment } });
    }
    await tx.invitation.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
    await writeAudit(tx, userId, "GLOBAL", "invitation.accepted", { roleCode: invite.roleCode }, userId);
    return { userId };
  });
}

export async function changeUserRole(actorId: string, targetId: string, roleCode: string) {
  if (!ROLES.includes(roleCode as RoleCode)) throw new Error("Rol invalid.");
  await prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const [actor, target, role] = await Promise.all([
      tx.user.findUnique({ where: { id: actorId }, include: { grants: { include: { role: true } } } }),
      tx.user.findUnique({ where: { id: targetId }, include: { grants: { include: { role: true } } } }),
      tx.role.findUnique({ where: { code: roleCode } }),
    ]);
    if (!actor || actor.disabledAt || !actor.grants.some((g) => g.environment === "REAL" && g.role.code === "administrator")) throw new Error("Acces interzis.");
    if (!target || target.disabledAt || !role) throw new Error("Cont sau rol invalid.");
    if (actorId === targetId) throw new Error("Administratorul nu își poate schimba propriul rol.");
    const wasAdmin = target.grants.some((g) => g.role.code === "administrator");
    if (roleCode === "administrator" && !wasAdmin && !canAddAdministrator(await activeAdministratorCount(tx))) throw new Error("Sunt deja doi administratori activi.");
    if (wasAdmin && roleCode !== "administrator" && !canRemoveAdministrator(await activeAdministratorCount(tx))) throw new Error("Nu se poate elimina ultimul administrator activ.");
    if (roleCode !== "membru" || !target.grants.some((grant) => grant.environment === "REAL" && grant.role.code === "membru")) {
      await revokePortalLink(tx, actorId, targetId);
    }
    await tx.userRole.deleteMany({ where: { userId: targetId } });
    const environments = environmentsForRole(roleCode as RoleCode);
    for (const environment of environments) await tx.userRole.create({ data: { userId: targetId, roleId: role.id, environment } });
    await writeAudit(tx, actorId, "GLOBAL", "role.changed", { from: [...new Set(target.grants.map((g) => g.role.code))], to: roleCode }, targetId);
  });
}

export async function deactivateUser(actorId: string, targetId: string) {
  await prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const actor = await tx.user.findUnique({ where: { id: actorId }, include: { grants: { include: { role: true } } } });
    const target = await tx.user.findUnique({ where: { id: targetId }, include: { grants: { include: { role: true } } } });
    if (!actor || actor.disabledAt || !actor.grants.some((g) => g.environment === "REAL" && g.role.code === "administrator")) throw new Error("Acces interzis.");
    if (!target || actorId === targetId) throw new Error("Nu se poate dezactiva acest cont.");
    if (!target.disabledAt && target.grants.some((g) => g.role.code === "administrator") && !canRemoveAdministrator(await activeAdministratorCount(tx))) throw new Error("Nu se poate dezactiva ultimul administrator activ.");
    await tx.user.update({ where: { id: targetId }, data: { disabledAt: new Date() } });
    await revokePortalLink(tx, actorId, targetId);
    await tx.session.deleteMany({ where: { userId: targetId } });
    await writeAudit(tx, actorId, "GLOBAL", "account.disabled", {}, targetId);
  });
}

export async function bootstrapFirstAdministrator(input: { token: string; email: string; name: string; password: string }) {
  const expected = process.env.P25_BOOTSTRAP_TOKEN;
  if (!expected || input.token.length !== expected.length || !timingSafeEqual(Buffer.from(input.token), Buffer.from(expected))) {
    throw new Error("Procedura inițială neautorizată.");
  }
  if (!input.email.trim() || !input.name.trim() || input.password.length < 8 || input.password.length > 128) throw new Error("Date inițiale invalide.");
  return prisma.$transaction(async (tx) => {
    await lockAdminChanges(tx);
    const setup = await tx.authSetup.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    if (setup.completedAt || await activeAdministratorCount(tx) !== 0) throw new Error("Configurarea inițială a fost deja folosită.");
    const userId = randomUUID();
    const email = input.email.trim().toLowerCase();
    await tx.user.create({ data: { id: userId, email, displayName: input.name.trim(), emailVerified: false } });
    await tx.account.create({ data: { id: randomUUID(), accountId: userId, providerId: "credential", userId, password: await hashPassword(input.password) } });
    const role = await tx.role.findUniqueOrThrow({ where: { code: "administrator" } });
    for (const environment of environmentsForRole("administrator")) await tx.userRole.create({ data: { userId, roleId: role.id, environment } });
    await tx.authSetup.update({ where: { id: 1 }, data: { completedAt: new Date() } });
    await writeAudit(tx, userId, "GLOBAL", "bootstrap.completed", {}, userId);
    return { userId };
  });
}
