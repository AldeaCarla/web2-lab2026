import { prisma } from "./prisma";
import { getAuthorizedContext, requireAdministrator, type AppEnvironment } from "./authz";

export async function getAccountsForAdministrator() {
  const actor = await requireAdministrator();
  if (!actor) return null;
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      displayName: true,
      disabledAt: true,
      grants: { select: { environment: true, role: { select: { code: true } } } },
    },
  });
  return users.map(({ grants, ...user }) => ({ ...user, ownAccount: user.id === actor.user.id, grants: grants.map(({ environment, role }) => ({ environment, role: role.code })) }));
}

export async function getPortalAdministration(environment: AppEnvironment) {
  if (!(await getAuthorizedContext(environment))?.roles.includes("administrator")) return null;
  const [users, members, apartments] = await Promise.all([
    prisma.user.findMany({
      where: { disabledAt: null, grants: { some: { environment, role: { code: "membru" } } } },
      select: { id: true, email: true, displayName: true, portalLink: { select: {
        memberId: true, member: { select: { assignments: {
          where: { environment }, orderBy: { validFrom: "desc" },
          select: { id: true, validFrom: true, validTo: true, apartment: { select: { label: true } } },
        } } },
      } } },
      orderBy: { email: "asc" },
    }),
    prisma.member.findMany({
      where: { environment, portalLink: null }, select: { id: true, displayName: true }, orderBy: { displayName: "asc" },
    }),
    prisma.apartment.findMany({ where: { environment }, select: { id: true, label: true }, orderBy: { label: "asc" } }),
  ]);
  const day = (date: Date) => date.toISOString().slice(0, 10);
  return {
    accounts: users.map((user) => ({
      id: user.id, label: user.displayName ? `${user.displayName} · ${user.email}` : user.email,
      memberId: user.portalLink?.memberId,
      assignments: user.portalLink?.member.assignments.map(({ id, apartment, validFrom, validTo }) =>
        ({ id, label: apartment.label, from: day(validFrom), to: validTo ? day(validTo) : null })) ?? [],
    })),
    members: members.map(({ id, displayName }) => ({ id, label: displayName })),
    apartments,
  };
}
