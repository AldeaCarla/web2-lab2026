"use server";

import { permits } from "../../lib/auth-policy";
import { revalidatePath } from "next/cache";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import {
  cancelReconciliation,
  ReconciliationError,
  runAutomaticReconciliation,
  saveManualReconciliation,
  manageIbanRule, identifyPayment,
  saveReturn, markPendingReturn, saveReconciliationSettings,
} from "../../lib/reconciliation/store";

type ActionResult = { message: string; error?: boolean };

async function reconcile(environment: AppEnvironment, form: FormData): Promise<ActionResult> {
  const context = await getAuthorizedContext(environment);
  if (!context || !permits(context.roles, "operate")) return { message: "Acces interzis.", error: true };

  const field = (name: string) => String(form.get(name) ?? "");
  const amount = () => {
    const raw = field("amount").trim().replace(",", ".");
    if (!raw) return undefined;
    if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(raw)) throw new ReconciliationError("Sumă invalidă.");
    const [lei, bani = ""] = raw.split(".");
    return BigInt(lei) * BigInt(100) + BigInt(bani.padEnd(2, "0"));
  };
  let message;
  try {
    switch (field("operation")) {
      case "auto": {
        if (environment !== "DEMO") return { message: "Potrivirea automată este disponibilă pentru Blocul A DEMO.", error: true };
        const count = await runAutomaticReconciliation(environment, context.user.id, field("month") || undefined, field("account") || undefined);
        message = `Încasări reconciliate automat: ${count}.`;
        break;
      }
      case "identify":
        await identifyPayment(environment, field("transactionId"), field("apartmentId"), context.user.id, field("reason"));
        message = "Apartament confirmat.";
        break;
      case "associate": {
        const [obligationId, obligation] = field("obligationId").split(":");
        const amountMinor = amount();
        if (amountMinor === undefined) throw new ReconciliationError("Completează suma alocată.");
        await saveManualReconciliation(environment, field("transactionId"), obligationId, context.user.id, amountMinor, field("reason"), field("advance") === "on", { credit: field("version"), obligation });
        message = "Alocare salvată.";
        break;
      }
      case "cancel":
        await cancelReconciliation(environment, field("id"), context.user.id, amount(), field("reason"));
        message = "Asociere anulată.";
        break;
      case "return":
        await saveReturn(environment, field("creditId"), field("debitId"), context.user.id, field("reason"), field("wrongTransfer") === "on");
        message = "Returnare asociată.";
        break;
      case "pendingReturn":
        await markPendingReturn(environment, field("debitId"), context.user.id, field("reason"));
        message = "Debit marcat ca returnare neasociată.";
        break;
      case "learnIban":
        await manageIbanRule(environment, context.user.id, field("transactionId"));
        message = "Regulă IBAN memorată.";
        break;
      case "disableIban":
        await manageIbanRule(environment, context.user.id, "", field("ruleId"));
        message = "Regulă IBAN dezactivată.";
        break;
      case "settings":
        await saveReconciliationSettings(environment, context.user.id, Number(field("automatic")), Number(field("manual")), field("newestFirst") === "on");
        message = "Configurare salvată.";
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
