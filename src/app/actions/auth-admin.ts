"use server";

import { requireAdministrator } from "../../lib/authz";
import { changeUserRole, createInvitation, deactivateUser } from "../../lib/account-management";

export async function inviteUser(email: string, roleCode: string, environments: unknown) {
  const actor = await requireAdministrator();
  if (!actor) throw new Error("Acces interzis.");
  return createInvitation(actor.user.id, email, roleCode, environments);
}

export async function updateUserRole(targetId: string, roleCode: string, environments: unknown) {
  const actor = await requireAdministrator();
  if (!actor) throw new Error("Acces interzis.");
  await changeUserRole(actor.user.id, targetId, roleCode, environments);
}

export async function disableUser(targetId: string) {
  const actor = await requireAdministrator();
  if (!actor) throw new Error("Acces interzis.");
  await deactivateUser(actor.user.id, targetId);
}
