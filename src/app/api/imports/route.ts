import { permits } from "../../../lib/auth-policy";
import { handleBankImport } from "../../../lib/imports/bank/http";
import { BankPreviewStale } from "../../../lib/imports/bank/store";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getAuthorizedContext } from "../../../lib/authz";
import { formatMinorAsRon } from "../../../lib/demo-dashboard-data";
import { ImportValidationError, maxDocumentBytes, parseDocument } from "../../../lib/imports/parse";
import { importEnvironment } from "../../../lib/imports/scope.mjs";
import { importIdentity, saveImport, validateImport } from "../../../lib/imports/store";

export const runtime = "nodejs";

const previewLifetimeSeconds = 900;

function signPreview(userId: string, sha256: string, expires: number) {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update(JSON.stringify(["p25-stage5", importEnvironment, userId, sha256, expires]))
    .digest();
}

function previewIsValid(token: FormDataEntryValue | null, userId: string, sha256: string) {
  if (typeof token !== "string" || !/^\d{10}\.[a-f0-9]{64}$/.test(token)) return false;
  const [timestamp, signature] = token.split(".");
  const expires = Number(timestamp);
  if (expires <= Date.now() / 1000) return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), signPreview(userId, sha256, expires));
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").origin) {
    return Response.json({ error: "Originea cererii nu este permisă." }, { status: 403 });
  }
  const context = await getAuthorizedContext(importEnvironment);
  if (!context || !permits(context.roles, "operate")) {
    return Response.json({ error: "Importul este permis administratorului și casierului DEMO." }, { status: 403 });
  }
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size <= 0 || size > maxDocumentBytes + 128 * 1024) {
    return Response.json({ error: "Fișierul trebuie să aibă cel mult 1 MiB." }, { status: 413 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Încărcarea fișierului este invalidă." }, { status: 400 });
  }
  const file = form.get("file");
  const phase = form.get("phase");
  if (!(file instanceof File) || !file.name || file.name.length > 255 || file.size > maxDocumentBytes || (phase !== "preview" && phase !== "confirm")) {
    return Response.json({ error: "Alege un document și o operație validă." }, { status: 400 });
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = form.get("format");
    if (format === "csv" || format === "xlsx") {
      return await handleBankImport(context.user.id, phase, { format, name: file.name, bytes }, form);
    }
    if ((format !== null && format !== "legacy" && format !== "pdf" && format !== "maintenance") ||
        (format === "pdf" && !/\.pdf$/i.test(file.name)) ||
        (format === "maintenance" && !/\.xlsx$/i.test(file.name))) {
      throw new ImportValidationError("Extensia nu corespunde formatului selectat.");
    }
    const document = await parseDocument(file.name, bytes);
    const upload = { name: file.name, bytes, document };
    const { sha256 } = importIdentity(upload);

    if (phase === "confirm") {
      if (!previewIsValid(form.get("token"), context.user.id, sha256)) {
        return Response.json({ error: "Previzualizarea a expirat sau fișierul s-a schimbat. Validează din nou." }, { status: 400 });
      }
      await saveImport(upload, context.user.id);
      return Response.json({ ok: true }, { status: 201 });
    }

    await validateImport(upload);
    const expires = Math.floor(Date.now() / 1000) + previewLifetimeSeconds;
    const token = `${expires}.${signPreview(context.user.id, sha256, expires).toString("hex")}`;
    const rows = document.kind === "MAINTENANCE" ?
      document.rows.map((row) => [`Ap. ${row.apartment}`, formatMinorAsRon(row.amount)]) :
      document.kind === "ASSOCIATION" ?
        document.rows.map((row) => [row.date, row.description, formatMinorAsRon(row.amount)]) :
        [[document.date, `Ap. ${document.apartment}`, formatMinorAsRon(document.amount)]];
    return Response.json({
      token,
      title: {
        MAINTENANCE: "Listă de întreținere",
        ASSOCIATION: "Extrasul asociației",
        RESIDENT: "Justificativ al locatarului",
      }[document.kind],
      period: `${document.start} – ${document.end}`,
      balances: document.kind === "MAINTENANCE" ? null :
        `Sold inițial ${formatMinorAsRon(document.opening)} · Sold final ${formatMinorAsRon(document.closing)}`,
      headers: document.kind === "MAINTENANCE" ? ["Apartament", "Sumă"] : ["Data", "Descriere", "Sumă"],
      rows,
    });
  } catch (error) {
    const message = error instanceof ImportValidationError
      ? error.message : "Documentul nu a putut fi prelucrat. Verifică fișierul și încearcă din nou.";
    return Response.json({ error: message }, { status: error instanceof BankPreviewStale ? 409 : 400 });
  }
}
