import Link from "next/link";
import { notFound } from "next/navigation";
import type { AppEnvironment } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { canReconcile } from "../../lib/reconciliation/access";
import { monthOf, reconciliationStatus } from "../../lib/reconciliation/matching";
import { getReconciliationData } from "../../lib/reconciliation/store";
import { obligationBalance } from "../../lib/finances/calculations";
import { ActionForm } from "./action-form";
import { reconcileDemo, reconcileReal } from "./actions";

export type ReconciliationParams = Promise<{ month?: string; status?: string }>;

const statuses = {
  reconciled: "Reconciliată",
  unreconciled: "Nereconciliată",
  inapplicable: "Neaplicabilă",
} as const;

const fieldClass = "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";
const dayFormat = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeZone: "UTC" });

export async function ReconciliationScreen({ environment, searchParams }: {
  environment: AppEnvironment;
  searchParams: ReconciliationParams;
}) {
  if (!await canReconcile(environment)) notFound();

  const [{ month, status }, { rows, obligations }] = await Promise.all([searchParams, getReconciliationData(environment)]);
  const months = [...new Set(rows.map((row) => monthOf(row.statement.periodStart)))].sort();
  const activeMonth = months.find((value) => value === month) ?? "";
  const activeStatus = Object.keys(statuses).find((value) => value === status) ?? "";
  const monthRows = rows.filter((row) => !activeMonth || monthOf(row.statement.periodStart) === activeMonth)
    .map((row) => ({ ...row, status: reconciliationStatus(row.amountMinor, row.reconciliation) }));
  const visibleRows = monthRows.filter((row) => !activeStatus || row.status === activeStatus);
  const counts = { reconciled: 0, unreconciled: 0, inapplicable: 0 };
  let total = BigInt(0);
  for (const row of monthRows) {
    counts[row.status]++;
    if (row.status === "reconciled") total += row.amountMinor;
  }

  const openObligations = obligations.map((obligation) => ({
    ...obligation,
    remaining: obligationBalance(obligation.amountMinor, obligation.reconciliations.map(({ transaction }) => transaction)).remaining,
  })).filter((obligation) => obligation.remaining > BigInt(0));

  const action = environment === "DEMO" ? reconcileDemo : reconcileReal;
  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-5 py-8">
      <Link href="/" className="w-fit text-sm font-semibold text-blue-800 underline">Înapoi la dashboard</Link>
      <div>
        <p className="text-sm font-semibold text-amber-900">{environment === "DEMO" ? "DEMO · DATE FICTIVE" : "REAL"}</p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-950">Reconciliere bancară</h1>
      </div>

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <form className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-semibold">Luna extrasului
            <select className={fieldClass} name="month" defaultValue={activeMonth}>
              <option value="">Toate lunile</option>
              {months.map((value) => <option key={value} value={value}>{formatDemoPeriod(new Date(`${value}-01`))}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Stare
            <select className={fieldClass} name="status" defaultValue={activeStatus}>
              <option value="">Toate stările</option>
              {Object.entries(statuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
          <button className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Aplică filtrele</button>
        </form>
        {environment === "DEMO" ? (
          <ActionForm action={action} label="Reconciliază automat">
            <input type="hidden" name="operation" value="auto" />
            <input type="hidden" name="month" value={activeMonth} />
          </ActionForm>
        ) : <p className="text-sm text-slate-700">În mediul REAL, asocierile se confirmă manual.</p>}
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          {Object.entries(statuses).map(([value, text]) => (
            <div key={value}><dt>{text}</dt><dd className="font-semibold">{counts[value as keyof typeof counts]}</dd></div>
          ))}
          <div><dt>Total reconciliat</dt><dd className="font-semibold">{formatMinorAsRon(total)}</dd></div>
        </dl>
      </section>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100">
            <tr>{["Data", "Descriere", "Sumă", "Stare", "Asociere"].map((label) => <th scope="col" className="p-3" key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const available = row.status === "unreconciled"
                ? openObligations.filter((obligation) => row.amountMinor <= obligation.remaining) : [];
              const association = row.reconciliation;
              return (
                <tr className="border-t border-slate-200 align-top" key={row.id}>
                  <td className="whitespace-nowrap p-3">{dayFormat.format(row.bookedAt)}</td>
                  <td className="p-3">{row.description ?? "—"}</td>
                  <td className="whitespace-nowrap p-3">{formatMinorAsRon(row.amountMinor)}</td>
                  <td className="p-3">{statuses[row.status]}</td>
                  <td className="p-3">
                    {association ? (
                      <div className="grid gap-2">
                        <p>{association.obligation.apartment.label} · {formatDemoPeriod(association.obligation.periodStart)}</p>
                        <p className="text-slate-600">{association.explanation ?? "Asociere manuală."}</p>
                        <ActionForm action={action} label="Anulează asocierea">
                          <input type="hidden" name="operation" value="cancel" />
                          <input type="hidden" name="id" value={association.id} />
                        </ActionForm>
                      </div>
                    ) : row.status === "unreconciled" && (available.length ? (
                      <ActionForm action={action} label="Asociază manual">
                        <input type="hidden" name="operation" value="associate" />
                        <input type="hidden" name="transactionId" value={row.id} />
                        <select name="obligationId" className={fieldClass} aria-label="Obligație" required defaultValue="">
                          <option value="" disabled>Alege obligația</option>
                          {available.map((item) => <option key={item.id} value={item.id}>{item.apartment.label} · {formatDemoPeriod(item.periodStart)} · rămas {formatMinorAsRon(item.remaining)}</option>)}
                        </select>
                      </ActionForm>
                    ) : <span className="text-slate-600">Nicio obligație cu sold disponibil suficient.</span>)}
                  </td>
                </tr>
              );
            })}
            {!visibleRows.length && <tr><td colSpan={5} className="p-4 text-slate-600">Nicio tranzacție pentru filtrele selectate.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
