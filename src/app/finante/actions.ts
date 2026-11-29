"use server";

import { revalidatePath } from "next/cache";
import { getAuthorizedContext } from "../../lib/authz";
import { adjustDemoPenalty, PenaltyError, publishDemoPenaltyPolicy, setDemoDueDate } from "../../lib/finances/settings";

function parseDate(input: string) {
  const date = new Date(input + "T00:00:00Z");
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(input) && Number.isFinite(+date) && date.toISOString().slice(0, 10) === input ? date : null;
}

function parseHundredths(input: string) {
  const parts = /^(\d{1,17})(?:[.,](\d{1,2}))?$/.exec(input);
  return parts ? BigInt(parts[1]) * BigInt(100) + BigInt((parts[2] ?? "").padEnd(2, "0")) : null;
}

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export async function saveDemoPenalty(_previous: { message: string }, form: FormData) {
  const context = await getAuthorizedContext("DEMO");
  if (!context?.roles.includes("administrator")) return { error: true, message: "Acces interzis." };
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const actor = context.user.id;
  const operation = field("operation");
  try {
    if (operation === "policy") {
      const rate = parseHundredths(field("rate"));
      const cap = parseHundredths(field("cap"));
      const startsOn = parseDate(field("startsOn"));
      if (!startsOn || rate === null || cap === null || !/^\d{1,10}$/.test(field("grace"))) {
        throw new PenaltyError("Introdu data, procentele și perioada de grație.");
      }
      await publishDemoPenaltyPolicy(actor, {
        startsOn, dailyBasisPoints: Number(rate), capBasisPoints: Number(cap), graceDays: Number(field("grace")),
      }, field("confirm") === "on");
    } else {
      const id = field("id");
      const version = field("version");
      if (!uuid.test(id)) throw new PenaltyError("Alege o obligație validă.");
      if (operation === "dueDate") {
        const date = parseDate(field("date"));
        if (field("date") && !date) throw new PenaltyError("Scadență invalidă.");
        await setDemoDueDate(actor, id, date, version);
      } else if (operation === "adjust") {
        const amount = parseHundredths(field("amount"));
        const reversal = field("reversal");
        if (amount === null || (reversal && !uuid.test(reversal))) throw new PenaltyError("Sumă sau referință invalidă.");
        await adjustDemoPenalty(actor, id, amount, field("reason"), version, reversal || null);
      } else {
        throw new PenaltyError("Operație invalidă.");
      }
    }
    revalidatePath("/finante");
    revalidatePath("/");
    revalidatePath("/rapoarte");
    return { message: "Operația a fost înregistrată." };
  } catch (error) {
    if (error instanceof PenaltyError) return { error: true, message: error.message };
    throw error;
  }
}
