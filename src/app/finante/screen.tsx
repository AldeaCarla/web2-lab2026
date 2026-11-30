import { permits } from "../../lib/auth-policy";
import { AppShell } from "../ui/shell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { getFinances } from "../../lib/finances/data";
import { ActionForm } from "../reconciliere/action-form";
import { civilDay } from "../../lib/finances/penalties";
import { saveDemoPenalty } from "./actions";

const dateFormat = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeZone: "UTC" });
const rateFormat = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const field = "w-fit rounded-lg border border-slate-300 px-2 py-1";

export async function FinanceScreen({ environment }: { environment: AppEnvironment }) {
  const context = await getAuthorizedContext(environment);
  if (!context || !permits(context.roles, "read")) notFound();

  const canEditPenalty = environment === "DEMO" && context.roles.includes("administrator");
  const data = await getFinances(environment, undefined, canEditPenalty);
  const zero = BigInt(0);
  const adjustable = canEditPenalty ? data.balances.filter(item => item.adjustments.length > 0 || (item.penalty.remaining ?? zero) > zero) : [];
  const adjustableIds = new Set(adjustable.map(item => item.id));
  const showHistorical = data.balances.some(item => item.penalty.historical !== null);
  const columns = ["Apartament", "Perioadă", "Datorat", "Achitat", "Rămas", "Stare", "Scadență", "Penalități",
    ...(showHistorical ? ["Estimare istorică"] : [])];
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
        <h2 className="text-xl font-semibold">Obligații și penalități</h2>
        <p className="text-sm text-slate-700">{environment === "DEMO"
          ? `Calcul la ${civilDay(data.asOf)} · Europe/Bucharest`
          : "Penalitățile REAL sunt necalculate până la confirmarea regulilor aplicabile."}</p>
        {data.settings.policies.length > 0 && <ul className="p25-card text-sm">
          {data.settings.policies.map(policy => <li key={policy.id}>
            {policy.startsOn.toISOString().slice(0, 10)} · {rateFormat.format(policy.dailyBasisPoints / 100)}% pe zi ·
            plafon {rateFormat.format(policy.capBasisPoints / 100)}% · grație {policy.graceDays} {policy.graceDays === 1 ? "zi" : "zile"}
          </li>)}
        </ul>}
        {canEditPenalty && (
          <ActionForm action={saveDemoPenalty} label="Publică politica">
            <input type="hidden" name="operation" value="policy" />
            <label className="grid gap-1 text-sm">Data intrării în vigoare<input className={field} name="startsOn" type="date" required /></label>
            <label className="grid gap-1 text-sm">Procent zilnic (%)
              <input className={field} name="rate" inputMode="decimal" required
                defaultValue={data.settings.legacyRate === null ? "" : rateFormat.format(data.settings.legacyRate / 100)} />
            </label>
            <label className="grid gap-1 text-sm">Plafon (% din principalul inițial)<input className={field} name="cap" inputMode="decimal" required /></label>
            <label className="grid gap-1 text-sm">Zile de grație<input className={field} name="grace" type="number" min="0" step="1" required /></label>
            <label className="flex items-center gap-2 text-sm"><input name="confirm" type="checkbox" required />
              Confirm data și valorile. Politica publicată este definitivă.
            </label>
          </ActionForm>
        )}
        <p className="text-xs text-muted sm:hidden">Derulează tabelul orizontal pentru a vedea toate coloanele.</p>
        <div className="min-w-0 overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Obligații și penalități">
          <table className="w-full text-left text-sm">
            <thead className="bg-sage/55"><tr>
              {columns.map((label) => (
                <th scope="col" className="p-2" key={label}>{label}</th>
              ))}
            </tr></thead>
            <tbody>
              {data.balances.map((item) => (
                <tr key={item.id} className="border-t border-sage align-top">
                  <th scope="row" className="min-w-32 p-2 text-left font-medium">{item.apartment.label}
                    {adjustableIds.has(item.id) && <a href={`#ajustare-${item.id}`} className="mt-1 block text-xs font-normal text-forest underline">Ajustări și istoric</a>}
                  </th>
                  <td className="p-2">{formatDemoPeriod(item.periodStart)}</td>
                  <td className="whitespace-nowrap p-2">{formatMinorAsRon(item.amountMinor)}</td>
                  <td className="whitespace-nowrap p-2">{formatMinorAsRon(item.paid)}</td>
                  <td className="whitespace-nowrap p-2">{formatMinorAsRon(item.remaining)}</td>
                  <td className="p-2"><span className={`p25-status ${item.status === "Achitată" ? "p25-status-good" : item.status === "Achitată parțial" ? "p25-status-partial" : "p25-status-open"}`}>{item.status}</span></td>
                  <td className="p-2">{canEditPenalty && !item.penalty.terms ? (
                    <ActionForm action={saveDemoPenalty} label="Salvează scadența">
                      <input type="hidden" name="operation" value="dueDate" />
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="version" value={item.version} />
                      <input key={item.dueAt?.toISOString()} className={field} aria-label={`Scadență pentru ${item.apartment.label}, ${formatDemoPeriod(item.periodStart)}`}
                        name="date" type="date" defaultValue={item.dueAt?.toISOString().slice(0, 10)} />
                    </ActionForm>
                  ) : item.dueAt ? dateFormat.format(item.dueAt) : "—"}</td>
                  <td className="min-w-44 p-2">
                    {item.penalty.gross === null ? "Necalculată" : (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs">
                        <dt>Calculată</dt><dd className="whitespace-nowrap text-right">{formatMinorAsRon(item.penalty.gross)}</dd>
                        <dt>Anulată</dt><dd className="whitespace-nowrap text-right">{formatMinorAsRon(item.penalty.waived!)}</dd>
                        <dt>Rămasă</dt><dd className="whitespace-nowrap text-right font-semibold">{formatMinorAsRon(item.penalty.remaining!)}</dd>
                      </dl>
                    )}
                  </td>
                  {showHistorical && <td className="whitespace-nowrap p-2">{item.penalty.historical === null ? "—" : formatMinorAsRon(item.penalty.historical)}</td>}
                </tr>
              ))}
              {!data.balances.length && <tr><td colSpan={columns.length} className="p-2">Nicio obligație în mediul activ.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {adjustable.length > 0 && <section className="grid min-w-0 gap-3">
        <h2 className="text-xl font-semibold">Ajustări și istoricul penalităților</h2>
        {adjustable.map(item => <details key={item.id} className="p25-card">
          <summary className="cursor-pointer font-medium">{item.apartment.label} · {formatDemoPeriod(item.periodStart)}</summary>
          <div id={`ajustare-${item.id}`} className="scroll-mt-6">
            <ul className="my-2 grid gap-2">
              {item.adjustments.map(event => <li key={event.id}>
                {event.day.toISOString().slice(0, 10)} · {event.reversalId ? "Corecție" : "Anulare"} · {formatMinorAsRon(event.amountMinor)}
                <br />Calculată {formatMinorAsRon(event.grossMinor)} · Rămasă {formatMinorAsRon(event.remainingMinor)}
                <br />Autor {data.adjustmentAuthors.get(event.actorId)?.trim() || event.actorId} · {event.reason}
                {data.adjustmentAuthors.get(event.actorId)?.trim() && <code className="block break-all text-xs text-muted">{event.actorId}</code>}
              </li>)}
            </ul>
            <ActionForm action={saveDemoPenalty} label="Confirmă ajustarea">
              <input type="hidden" name="operation" value="adjust" />
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="version" value={item.version} />
              <label className="grid gap-1">Operație
                <select name="reversal" className={field}>
                  <option value="">Anulare</option>
                  {item.adjustments.filter(event => !event.reversalId).map(event => <option key={event.id} value={event.id}>
                    Corectează {event.day.toISOString().slice(0, 10)} · {formatMinorAsRon(event.amountMinor)}
                  </option>)}
                </select>
              </label>
              <label className="grid gap-1">Sumă (lei)<input name="amount" inputMode="decimal" className={field} required /></label>
              <label className="grid gap-1">Motiv<textarea name="reason" maxLength={200} className={field} required /></label>
            </ActionForm>
          </div>
        </details>)}
      </section>}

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
