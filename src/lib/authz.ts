import { headers } from "next/headers";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { isAuthRole, type AuthRole } from "./auth-policy";

export type AppRole = AuthRole;
export type AppEnvironment = "DEMO" | "REAL";

export async function getAuthorizedContext(environment: AppEnvironment) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, disabledAt: true },
  });
  if (!user || user.disabledAt) return null;

  const grants = await prisma.userRole.findMany({
    where: { userId: user.id, environment },
    select: { role: { select: { code: true } } },
  });
  const roles = grants.map(({ role }) => role.code).filter(isAuthRole);
  if (!roles.length) return null;
  return { user, roles, environment };
}

export async function requireAdministrator() {
  const context = await getAuthorizedContext("REAL");
  if (!context || !context.roles.includes("administrator")) return null;
  return context;
}
