import { prisma } from "./prisma";
import { requireAdministrator } from "./authz";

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
      grants: { where: { environment: "REAL" }, select: { role: { select: { code: true } } } },
    },
  });
  return users.map((user) => ({ ...user, roles: user.grants.map(({ role }) => role.code) }));
}
