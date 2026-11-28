import { createHmac, timingSafeEqual } from "node:crypto";
import { formatMinorAsRon } from "../../demo-dashboard-data";
import { ImportValidationError } from "../parse";
import { bankImportsEnabled } from "./activation";
import type { BankDecisions } from "./plan";
import { BankPreviewStale, confirmBankImport, previewBankImport, type BankUpload } from "./store";

function signature(actor: string, upload: BankUpload, account: string, sha: string, version: string, expires: number) {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update(JSON.stringify(["p25-bank-v1", "DEMO", actor, upload.format, account, sha, version, expires])).digest();
}

function decisionsOf(raw: FormDataEntryValue | null): BankDecisions {
  if (raw === null) return {};
  if (typeof raw !== "string" || raw.length > 120000) throw new ImportValidationError("Decizii manuale invalide.");
  let data: unknown;
  try { data = JSON.parse(raw); }
  catch { throw new ImportValidationError("Decizii manuale invalide."); }
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.entries(data).some(([key, value]) => !/^[1-9]\d{0,3}$/.test(key) ||
        typeof value !== "string" || (value !== "new" && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)))) {
    throw new ImportValidationError("Decizii manuale invalide.");
  }
  return data as BankDecisions;
}

export async function handleBankImport(actor: string, phase: "preview" | "confirm", upload: BankUpload, form: FormData) {
  if (!bankImportsEnabled()) return Response.json({ error: "Formatele bancare sintetice sunt disponibile doar în instanța izolată de test." }, { status: 403 });
  if (!upload.name.toLowerCase().endsWith("." + upload.format)) throw new ImportValidationError("Extensia nu corespunde formatului selectat.");
  if (phase === "confirm") {
    const token = form.get("token");
    if (typeof token !== "string" || !/^\d{10}\.[a-f0-9]{64}$/.test(token)) throw new BankPreviewStale("Previzualizează din nou extrasul.");
    const [timestamp, signed] = token.split(".");
    const expires = Number(timestamp);
    const result = await confirmBankImport(upload, actor, decisionsOf(form.get("decisions")), (account, sha, version) =>
      expires > Date.now() / 1000 && timingSafeEqual(Buffer.from(signed, "hex"), signature(actor, upload, account, sha, version, expires)));
    return Response.json({ ok: true, confirmed: result.confirmed, counts: result.counts }, { status: 201 });
  }

  const { document, account, sha256, version, plan } = await previewBankImport(upload);
  const expires = Math.floor(Date.now() / 1000) + 900;
  const token = `${expires}.${signature(actor, upload, account.id, sha256, version, expires).toString("hex")}`;
  const money = (v: bigint | null) => v === null ? "Indisponibil" : formatMinorAsRon(v);
  const statuses = { new: "Nouă", duplicate: "Duplicat confirmat", uncertain: "Duplicat incert" };
  return Response.json({
    token,
    title: (upload.format === "csv" ? "P25 CSV – sumă cu semn" : "P25 XLSX – debit și credit") + " · " + account.label,
    period: `${document.start} – ${document.end}`,
    balances: `Sold inițial declarat: ${money(document.opening)} · Sold final declarat: ${money(document.closing)} · ${plan.confirmed ? "Sold confirmat" : "Sold neconfirmat"}`,
    headers: ["Rând", "Data", "Descriere", "Sumă", "Stare și motiv", "Decizie"],
    rows: plan.rows.map(({ row, status, reason }) => [String(row.position), row.date, row.description ?? "—", money(row.amount), statuses[status] + " · " + reason]),
    counts: plan.counts, confirmed: plan.confirmed, errors: plan.errors, warnings: plan.warnings,
    review: plan.rows.filter(row => row.status === "uncertain").map(({ row, allowNew, candidates }) => ({ position: row.position, allowNew, candidates })),
  });
}
