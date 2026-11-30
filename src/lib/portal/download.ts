import { getAuthorizedContext, type AppEnvironment } from "../authz";
import { formatDemoPeriod, formatMinorAsRon } from "../demo-dashboard-data";
import { reportAssociation } from "../reports/data";
import { reportMonth } from "../reports/model";
import { renderReportPdf } from "../reports/pdf";
import { loadMemberPortal } from "./data";

const headers = { "Cache-Control": "private, no-store" };

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers });
}

export async function downloadMemberPdf(request: Request, environment: AppEnvironment) {
  const context = await getAuthorizedContext(environment);
  if (!context?.roles.includes("membru")) return error("Acces indisponibil.", 403);
  const now = new Date();
  const portal = await loadMemberPortal(context.user.id, now, environment);
  if (!portal) return error("Acces indisponibil.", 403);

  const query = new URL(request.url).searchParams;
  const months = query.getAll("luna");
  const [month] = months;
  if (months.length !== 1 || query.size !== 1 || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) {
    return error("Lună invalidă.", 400);
  }
  const obligations = portal.obligations.filter(row => reportMonth(row.periodStart) === month);
  if (!obligations.length) return error("Luna nu este disponibilă.", 404);

  const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeZone: "UTC" });
  const pdf = await renderReportPdf({
    association: reportAssociation(environment) ?? "P25",
    environment,
    title: "Extras personal al listei de plată",
    period: formatDemoPeriod(obligations[0].periodStart),
    generatedAt: date.format(now),
    notes: [portal.apartment],
    tables: [{
      title: "Obligații lunare",
      columns: ["Scadență", "Datorat", "Achitat", "Rămas", "Penalități"],
      rows: obligations.map(row => [
        row.dueAt ? date.format(row.dueAt) : "Nespecificată",
        formatMinorAsRon(row.amountMinor),
        formatMinorAsRon(row.paid),
        formatMinorAsRon(row.remaining),
        row.penalty.remaining === null ? "Necalculată" : formatMinorAsRon(row.penalty.remaining),
      ]),
    }],
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="p25-extras-${environment.toLowerCase()}-${month}.pdf"`,
    },
  });
}
