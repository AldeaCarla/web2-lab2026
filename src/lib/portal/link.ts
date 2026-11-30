import type { Prisma } from "../../generated/prisma/client";
import { writeAudit } from "../audit";

export async function revokePortalLink(db: Prisma.TransactionClient, actorId: string, userId: string) {
  const link = await db.portalMemberLink.findUnique({ where: { userId } });
  if (!link) return;
  await db.portalMemberLink.delete({ where: { userId } });
  await writeAudit(db, actorId, link.environment, "member.unlinked", { memberId: link.memberId }, userId);
}
