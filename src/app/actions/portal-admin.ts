"use server";

import { revalidatePath } from "next/cache";
import { requireAdministrator } from "../../lib/authz";
import { endPortalAssignment, removePortalAccess, updatePortalAssignment } from "../../lib/portal/admin";

export async function managePortal(form: FormData) {
  const actor = await requireAdministrator();
  if (!actor) return { error: "Acces interzis." };
  const field = (name: string) => String(form.get(name) ?? "");
  const userId = field("userId");
  try {
    switch (field("operation")) {
      case "assign":
        await updatePortalAssignment(actor.user.id, {
          userId, memberId: field("memberId"), apartmentId: field("apartmentId"),
          validFrom: field("validFrom"), replace: field("replace") === "on",
        });
        break;
      case "end":
        await endPortalAssignment(actor.user.id, userId, field("assignmentId"), field("validTo"));
        break;
      case "revoke":
        await removePortalAccess(actor.user.id, userId);
        break;
      default:
        return { error: "Operație invalidă." };
    }
  } catch {
    return { error: "Operația a fost respinsă. Verifică apartamentul, contul, datele și suprapunerile." };
  }
  revalidatePath("/");
  return {};
}
