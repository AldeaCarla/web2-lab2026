import { AppShell } from "../ui/shell";
import { notFound } from "next/navigation";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import { permits } from "../../lib/auth-policy";
import { loadReport, monthLabel, reportAssociation } from "../../lib/reports/data";
import { parseReportSelection, reportTitles } from "../../lib/reports/model";

export type ReportSearch = Promise<Record<string, string | string[] | undefined>>;

export async function ReportsScreen({ environment, searchParams }: { environment: AppEnvironment; searchParams: ReportSearch }) {
  const context = await getAuthorizedContext(environment);
  if (!context || !permits(context.roles, "read")) notFound();
  const query = await searchParams;
  const selection = parseReportSelection(
    Array.isArray(query.raport) ? "" : query.raport ?? null,
    Array.isArray(query.luna) ? "" : query.luna ?? null,
  );
  const association = reportAssociation(environment);
  const reference = new Date();
  const report = selection && association ? await loadReport(environment, selection, association, reference) : null;
  const action = environment === "DEMO" ? "/rapoarte" : "/real/rapoarte";
  const document = report?.document;
  const error = !selection ? "Raport sau lună invalidă."
    : !association ? "Configurează denumirea asociației REAL înainte de a genera rapoarte."
    : report?.invalidMonth ? "Luna selectată nu este disponibilă pentru acest raport." : null;

  return AppShell({ current: action, mode: environment, children: <main className="p25-page">
      <div>
        <h1>Rapoarte</h1>
        <p className="text-sm text-muted">{environment === "DEMO" ? "DEMO · DATE FICTIVE" : "REAL"}</p>
      </div>
      <form action={action} className="flex flex-wrap items-end gap-3 p25-card">
        <label className="grid gap-1 text-sm font-medium">
          Raport
          <select name="raport" defaultValue={selection?.kind ?? "intretinere"} className="rounded border border-slate-300 p-2">
            {Object.entries(reportTitles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Perioadă
          <select name="luna" defaultValue={report?.invalidMonth ? "toate" : selection?.month ?? "toate"} className="rounded border border-slate-300 p-2">
            <option value="toate">Toate lunile</option>
            {report?.months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
          </select>
        </label>
        <button type="submit" className="p25-button">Afișează</button>
        {permits(context.roles, "export") && selection && document && !error && (
          <a className="p25-secondary"
            href={`/api/reports/${environment.toLowerCase()}?raport=${selection.kind}&luna=${selection.month}&referinta=${encodeURIComponent(reference.toISOString())}`}>
            Descarcă PDF
          </a>
        )}
      </form>
      {error && <p role="alert" className="rounded bg-amber-50 p-4 text-amber-950">{error}</p>}
      {document && !error && (
        <>
          <div>
            <p className="text-sm">{document.association}</p>
            <h2 className="text-xl font-semibold">{document.title}</h2>
            <p>{document.period} · Generat la {document.generatedAt}</p>
            {document.notes.map((note) => <p className="text-sm text-slate-700" key={note}>{note}</p>)}
          </div>
          {document.tables.map((table, tableIndex) => (
            <div key={tableIndex} className="overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Tabel">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="px-4 py-3 text-left font-semibold">{table.title}</caption>
                <thead className="bg-sage/55"><tr>
                  {table.columns.map((column) => <th key={column} scope="col" className="px-4 py-2">{column}</th>)}
                </tr></thead>
                <tbody>{table.rows.map((row, rowIndex) => (
                  <tr className="border-t border-sage" key={rowIndex}>
                    {row.map((cell, index) => <td key={index} className="px-4 py-2">{cell}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </main> });
}
