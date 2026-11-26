import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./prisma";

export type AppRole = "administrator" | "casier" | "membru";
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
  const roles = grants.map(({ role }) => role.code).filter((role): role is AppRole =>
    role === "administrator" || role === "casier" || role === "membru",
  );
  if (!roles.length) return null;
  return { user, roles, environment };
}

export async function requireEnvironmentAccess(environment: AppEnvironment) {
  const context = await getAuthorizedContext(environment);
  if (!context) redirect("/login");
  if (environment === "DEMO" && context.roles.includes("membru")) redirect("/forbidden");
  return context;
}

export async function requireAdministrator() {
  const context = await getAuthorizedContext("REAL");
  if (!context || !context.roles.includes("administrator")) return null;
  return context;
}

export async function canAccessMemberData(userId: string, memberId: string) {
  // Q-018 remains open: until an identity link is approved, member data access fails closed.
  void userId;
  void memberId;
  return false;
}
