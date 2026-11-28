import { AppShell } from "../ui/shell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { getFinances } from "../../lib/finances/data";
import { ActionForm } from "../reconciliere/action-form";
import { saveDemoPenalty } from "./actions";

const dateFormat = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeZone: "UTC" });
const rateFormat = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const field = "w-fit rounded-lg border border-slate-300 px-2 py-1";

export async function FinanceScreen({ environment }: { environment: AppEnvironment }) {
  const context = await getAuthorizedContext(environment);
  if (!context?.roles.some((role) => role === "administrator" || role === "casier")) notFound();

  const data = await getFinances(environment);
  const canEditPenalty = environment === "DEMO" && context.roles.includes("administrator");
  const zero = BigInt(0);
  const totals = data.balances.reduce((sum, item) => ({
    due: sum.due + item.amountMinor, paid: sum.paid + item.paid, remaining: sum.remaining + item.remaining,
    settled: sum.settled + Number(item.status === "Achitată"),
  }), { due: zero, paid: zero, remaining: zero, settled: 0 });
  const metrics = [
    ["Apartamente", data.apartments],
    ["Obligații achitate integral", totals.settled],
    ["Total datorat", formatMinorAsRon(totals.due)],
    ["Total achitat", formatMinorAsRon(totals.paid)],
    ["Principal rămas de plată", formatMinorAsRon(totals.remaining)],
  ];

  return AppShell({ current: environment === "DEMO" ? "/finante" : "/real/finante", mode: environment, children: <main className="p25-page">
      <div className="flex flex-wrap gap-4 text-sm font-semibold text-forest underline">
        <Link href={environment === "DEMO" ? "/reconciliere" : "/real/reconciliere"}>Reconciliere</Link>
      </div>
      <div>
        <p className="text-sm font-semibold text-amber-900">{environment === "DEMO" ? "DEMO · DATE FICTIVE" : "REAL"}</p>
        <h1>Obligații și cheltuieli</h1>
      </div>
      <dl className="grid gap-4 p25-card text-sm sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">Obligații și penalități estimate</h2>
        {environment === "DEMO" ? (
          <p className="text-sm text-slate-700">Calcul la {dateFormat.format(data.asOf)} · Procent zilnic {data.dailyBasisPoints === null
            ? "neconfigurat" : `${rateFormat.format(data.dailyBasisPoints / 100)}%`} · Regulă didactică</p>
        ) : <p className="text-sm text-slate-700">Penalitățile REAL sunt necalculate până la confirmarea regulilor aplicabile.</p>}
        {canEditPenalty && (
          <ActionForm action={saveDemoPenalty} label="Salvează procentul">
            <input type="hidden" name="operation" value="rate" />
            <label className="grid gap-1 text-sm">
              Procent zilnic DEMO (%)
              <input key={data.dailyBasisPoints} className={field} name="rate" inputMode="decimal" maxLength={6}
                defaultValue={data.dailyBasisPoints === null ? "" : rateFormat.format(data.dailyBasisPoints / 100)} />
            </label>
            <p className="text-sm text-muted">Lasă câmpul gol pentru a dezactiva estimarea.</p>
          </ActionForm>
        )}
        <div className="overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Tabel">
          <table className="w-full text-left text-sm">
            <thead className="bg-sage/55"><tr>
              {["Apartament", "Perioadă", "Datorat", "Achitat", "Rămas", "Stare", "Scadență", "Penalitate estimată"].map((label) => (
                <th scope="col" className="p-3" key={label}>{label}</th>
              ))}
            </tr></thead>
            <tbody>
              {data.balances.map((item) => (
                <tr key={item.id} className="border-t border-sage align-top">
                  <td className="p-3">{item.apartment.label}</td>
                  <td className="p-3">{formatDemoPeriod(item.periodStart)}</td>
                  <td className="whitespace-nowrap p-3">{formatMinorAsRon(item.amountMinor)}</td>
                  <td className="whitespace-nowrap p-3">{formatMinorAsRon(item.paid)}</td>
                  <td className="whitespace-nowrap p-3">{formatMinorAsRon(item.remaining)}</td>
                  <td className="p-3"><span className={`p25-status ${item.status === "Achitată" ? "p25-status-good" : item.status === "Achitată parțial" ? "p25-status-partial" : "p25-status-open"}`}>{item.status}</span></td>
                  <td className="p-3">{canEditPenalty ? (
                    <ActionForm action={saveDemoPenalty} label="Salvează scadența">
                      <input type="hidden" name="operation" value="dueDate" />
                      <input type="hidden" name="id" value={item.id} />
                      <input key={item.dueAt?.toISOString()} className={field} aria-label={`Scadență pentru ${item.apartment.label}, ${formatDemoPeriod(item.periodStart)}`}
                        name="date" type="date" defaultValue={item.dueAt?.toISOString().slice(0, 10)} />
                    </ActionForm>
                  ) : item.dueAt ? dateFormat.format(item.dueAt) : "—"}</td>
                  <td className="whitespace-nowrap p-3">{item.penalty === null ? "Necalculată" : formatMinorAsRon(item.penalty)}</td>
                </tr>
              ))}
              {!data.balances.length && <tr><td colSpan={8} className="p-3">Nicio obligație în mediul activ.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">Ieșiri bancare pe lună și categorie</h2>
        <dl className="grid gap-3 p25-card text-sm sm:grid-cols-3">
          {([
            ["Plăți către furnizori și servicii", data.suppliers],
            ["Comisioane bancare", data.fees],
            ["Total cheltuieli identificate", data.suppliers + data.fees],
            ["Ieșiri necategorizate", data.uncategorized],
          ] as const).map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className="font-semibold">{formatMinorAsRon(amount)}</dd></div>)}
          {data.closingBalance !== null && <div><dt>Sold bancar final</dt><dd className="font-semibold">{formatMinorAsRon(data.closingBalance)}</dd></div>}
        </dl>
        <div className="overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Tabel">
          <table className="w-full text-left text-sm">
            <thead className="bg-sage/55"><tr>{["Luna", "Categorie", "Sumă"].map((label) => <th scope="col" key={label} className="p-3">{label}</th>)}</tr></thead>
            <tbody>
              {data.expenses.map(({ month, category, amount }) => (
                <tr className="border-t border-sage" key={`${month}:${category}`}>
                  <td className="p-3">{formatDemoPeriod(new Date(`${month}-01`))}</td><td className="p-3">{category}</td>
                  <td className="p-3">{formatMinorAsRon(amount)}</td>
                </tr>
              ))}
              {!data.expenses.length && <tr><td colSpan={3} className="p-3">Nicio ieșire bancară în mediul activ.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main> });
}
