"use server";

import { revalidatePath } from "next/cache";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import {
  cancelReconciliation,
  ReconciliationError,
  runAutomaticReconciliation,
  saveManualReconciliation,
} from "../../lib/reconciliation/store";

type ActionResult = { message: string; error?: boolean };

async function reconcile(environment: AppEnvironment, form: FormData): Promise<ActionResult> {
  const context = await getAuthorizedContext(environment);
  if (!context?.roles.some((role) => role === "administrator" || role === "casier")) return { message: "Acces interzis.", error: true };

  const field = (name: string) => String(form.get(name) ?? "");
  let message;
  try {
    switch (field("operation")) {
      case "auto": {
        if (environment !== "DEMO") return { message: "Potrivirea automată este disponibilă pentru Blocul A DEMO.", error: true };
        const count = await runAutomaticReconciliation(environment, context.user.id, field("month") || undefined);
        message = `Încasări reconciliate automat: ${count}.`;
        break;
      }
      case "associate":
        await saveManualReconciliation(environment, field("transactionId"), field("obligationId"), context.user.id);
        message = "Asociere salvată.";
        break;
      case "cancel":
        await cancelReconciliation(environment, field("id"), context.user.id);
        message = "Asociere anulată.";
        break;
      default:
        return { message: "Operație invalidă.", error: true };
    }
  } catch (error) {
    return {
      message: error instanceof ReconciliationError ? error.message : "Operația a eșuat. Încearcă din nou.",
      error: true,
    };
  }
  revalidatePath(environment === "DEMO" ? "/reconciliere" : "/real/reconciliere");
  return { message };
}

export async function reconcileDemo(_previous: ActionResult, form: FormData) {
  return reconcile("DEMO", form);
}

export async function reconcileReal(_previous: ActionResult, form: FormData) {
  return reconcile("REAL", form);
}
