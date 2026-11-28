import { getAuthorizedContext, type AppEnvironment } from "../authz";

export async function canReconcile(environment: AppEnvironment) {
  const context = await getAuthorizedContext(environment);
  return context?.roles.some((role) => role === "administrator" || role === "casier") ?? false;
}
