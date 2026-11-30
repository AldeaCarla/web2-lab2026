import { getAuthorizedContext, type AppEnvironment } from "../authz";
import { permits } from "../auth-policy";
import { loadReport, reportAssociation } from "./data";
import { parseReportReference, parseReportSelection } from "./model";
import { renderReportPdf } from "./pdf";

const headers = { "Cache-Control": "private, no-store" };

export async function downloadReport(request: Request, environment: AppEnvironment) {
  const context = await getAuthorizedContext(environment);
  if (!context || !permits(context.roles, "export")) {
    return Response.json({ error: "Acces restricționat." }, { status: 403, headers });
  }
  const query = new URL(request.url).searchParams;
  const selection = query.getAll("raport").length <= 1 && query.getAll("luna").length <= 1
    ? parseReportSelection(query.get("raport"), query.get("luna")) : null;
  const reference = query.getAll("referinta").length <= 1 ? parseReportReference(query.get("referinta")) : null;
  if (!selection || !reference) {
    return Response.json({ error: "Raport, lună sau referință invalidă." }, { status: 400, headers });
  }
  const association = reportAssociation(environment);
  if (!association) {
    return Response.json({ error: "Denumirea asociației REAL trebuie configurată." }, { status: 503, headers });
  }
  const { document, invalidMonth } = await loadReport(environment, selection, association, reference);
  if (invalidMonth) {
    return Response.json({ error: "Luna selectată nu este disponibilă pentru acest raport." }, { status: 400, headers });
  }
  const pdf = await renderReportPdf(document);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="p25-${environment.toLowerCase()}-${selection.kind}-${selection.month}.pdf"`,
    },
  });
}
