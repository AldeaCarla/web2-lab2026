import type { Prisma } from "../../generated/prisma/client";
import type { AppEnvironment } from "../authz";

export async function lockFinancialEnvironment(db: Prisma.TransactionClient, environment: AppEnvironment) {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(25093, ${environment === "DEMO" ? 1 : 2})`;
}
