import Link from "next/link";
import { redirect } from "next/navigation";
import type { AppEnvironment } from "../../lib/authz";
import { canReconcile } from "../../lib/reconciliation/access";
import { loadReport, monthLabel, reportAssociation } from "../../lib/reports/data";
import { parseReportSelection, reportTitles } from "../../lib/reports/model";

export type ReportSearch = Promise<Record<string, string | string[] | undefined>>;

export async function ReportsScreen({ environment, searchParams }: { environment: AppEnvironment; searchParams: ReportSearch }) {
  if (!(await canReconcile(environment))) redirect("/login");
  const query = await searchParams;
  const selection = parseReportSelection(
    Array.isArray(query.raport) ? "" : query.raport ?? null,
    Array.isArray(query.luna) ? "" : query.luna ?? null,
  );
  const association = reportAssociation(environment);
  const report = selection && association ? await loadReport(environment, selection, association) : null;
  const action = environment === "DEMO" ? "/rapoarte" : "/real/rapoarte";
  const document = report?.document;
  const error = !selection ? "Raport sau lună invalidă."
    : !association ? "Configurează denumirea asociației REAL înainte de a genera rapoarte."
    : report?.invalidMonth ? "Luna selectată nu este disponibilă pentru acest raport." : null;

  return (
    <main className="mx-auto grid max-w-7xl gap-5 px-5 py-8">
      <div>
        <Link href="/" className="text-sm text-blue-800 underline">Dashboard</Link>
        <h1 className="mt-2 text-3xl font-semibold">Rapoarte</h1>
        <p className="text-sm text-slate-600">{environment === "DEMO" ? "DEMO · DATE FICTIVE" : "REAL"}</p>
      </div>
      <form action={action} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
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
        <button type="submit" className="rounded bg-blue-800 px-4 py-2 text-sm font-semibold text-white">Afișează</button>
        {selection && document && !error && (
          <a className="rounded border border-blue-800 px-4 py-2 text-sm font-semibold text-blue-800"
            href={`/api/reports/${environment.toLowerCase()}?raport=${selection.kind}&luna=${selection.month}`}>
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
            <div key={tableIndex} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="px-4 py-3 text-left font-semibold">{table.title}</caption>
                <thead className="bg-slate-100"><tr>
                  {table.columns.map((column) => <th key={column} scope="col" className="px-4 py-2">{column}</th>)}
                </tr></thead>
                <tbody>{table.rows.map((row, rowIndex) => (
                  <tr className="border-t border-slate-200" key={rowIndex}>
                    {row.map((cell, index) => <td key={index} className="px-4 py-2">{cell}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </main>
  );
}
