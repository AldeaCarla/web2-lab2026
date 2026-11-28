"use server";

import { revalidatePath } from "next/cache";
import { getAuthorizedContext } from "../../lib/authz";
import { setDemoDueDate, setDemoPenaltyRate } from "../../lib/finances/settings";

export async function saveDemoPenalty(_previous: { message: string }, form: FormData) {
  const context = await getAuthorizedContext("DEMO");
  if (!context?.roles.includes("administrator")) return { error: true, message: "Acces interzis." };

  const field = (name: string) => String(form.get(name) ?? "").trim();

  if (field("operation") === "rate") {
    const rate = field("rate");
    const parts = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(rate);
    const dailyBasisPoints = !rate ? null : parts ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0")) : -1;
    if (dailyBasisPoints !== null && (dailyBasisPoints < 0 || dailyBasisPoints > 10000)) {
      return { error: true, message: "Introdu un procent zilnic între 0 și 100, cu maximum două zecimale." };
    }
    await setDemoPenaltyRate(context.user.id, dailyBasisPoints);
    revalidatePath("/finante");
    return { message: "Procent salvat." };
  }

  if (field("operation") !== "dueDate") return { error: true, message: "Operație invalidă." };
  const id = field("id");
  const input = field("date");
  const dueAt = input ? new Date(`${input}T00:00:00Z`) : null;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
      (dueAt && (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input) ||
        !Number.isFinite(dueAt.getTime()) || dueAt.toISOString().slice(0, 10) !== input))) {
    return { error: true, message: "Scadență sau obligație invalidă." };
  }

  const saved = await setDemoDueDate(context.user.id, id, dueAt);
  if (!saved) return { error: true, message: "Obligația nu există în mediul activ." };
  revalidatePath("/finante");
  return { message: "Scadență salvată." };
}
