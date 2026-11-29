import Link from "next/link";
import { redirect } from "next/navigation";
import { formatMinorAsRon, getDemoDashboardMetrics, getDemoDashboardSummary } from "../lib/demo-dashboard-data";
import { getAuthorizedContext } from "../lib/authz";
import { getAccountsForAdministrator, getPortalAdministration } from "../lib/account-queries";
import { monthLabel } from "../lib/reports/data";
import { AccountsPanel } from "./admin/accounts-panel";
import { PortalPanel } from "./admin/portal-panel";
import { DashboardCharts } from "./dashboard-charts";
import { AppShell } from "./ui/shell";
import { MetricCard } from "./ui/metric-card";

export const dynamic = "force-dynamic";

const money = (amount: bigint | null | undefined) => amount == null ? "Indisponibil" : formatMinorAsRon(amount);

export default async function Home({ searchParams }: { searchParams: Promise<{ luna?: string | string[] }> }) {
  const context = await getAuthorizedContext("DEMO");
  if (!context || context.roles.includes("membru")) {
    const real = await getAuthorizedContext("REAL");
    if (real?.roles.includes("membru")) redirect("/portal");
    redirect("/login");
  }
  const { luna } = await searchParams;
  const selection = typeof luna === "string" ? luna : luna === undefined ? "toate" : "";
  const administrator = context.roles.includes("administrator");
  const [adminAccounts, portalAdmin] = await Promise.all([
    administrator ? getAccountsForAdministrator() : null,
    administrator ? getPortalAdministration() : null,
  ]);
  const data = await Promise.all([getDemoDashboardMetrics(selection), getDemoDashboardSummary()])
    .catch(() => null);
  const metrics = data?.[0];
  const summary = data?.[1];
  const bank = metrics?.bank;
  return AppShell({ mode: "DEMO", current: "/", children: <main className="p25-page" id="dashboard">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1>Dashboard financiar</h1>
        <p className="p25-subtitle">Situația încasărilor, a cheltuielilor și a obligațiilor Blocului A.</p>
      </div>
      {metrics && <form className="flex flex-wrap items-end gap-2" action="/">
        <label className="grid gap-1 text-xs font-semibold">Perioadă
          <select name="luna" className="p25-field" defaultValue={metrics.invalid ? "toate" : selection}>
            <option value="toate">Toate lunile</option>
            {metrics.months.map(month => <option key={month} value={month}>{monthLabel(month)}</option>)}
          </select>
        </label>
        <button type="submit" className="p25-button">Aplică</button>
      </form>}
    </div>

    {!data && <p role="alert">Datele DEMO nu pot fi încărcate momentan.</p>}
    {metrics?.invalid && <p className="p25-notice p25-notice-warning">Luna solicitată nu este disponibilă. Selectează o perioadă din listă.</p>}
    {metrics && !metrics.invalid && <>
      <section className="p25-metrics" aria-label="Indicatori financiari">
        <MetricCard label="Încasări" value={money(bank?.credits)} icon="down" />
        <MetricCard label="Cheltuieli" value={money(bank?.debits)} icon="up" />
        <MetricCard label="Sold bancar" value={money(bank?.closing)} icon="building" featured
          detail={bank?.confirmed ? "Confirmat din extrase" : bank ? "Sold neconfirmat" : "Fără extrase pentru perioadă"} />
        <MetricCard label="Principal rămas de plată" value={money(metrics.remaining)} icon="file" />
      </section>
      <section className="p25-metrics" aria-label="Penalități DEMO">
        <MetricCard label="Penalitate calculată" value={metrics.penalty.gross === null ? "Necalculată" : money(metrics.penalty.gross)} icon="file" />
        <MetricCard label="Penalitate anulată" value={metrics.penalty.waived === null ? "Necalculată" : money(metrics.penalty.waived)} icon="file" />
        <MetricCard label="Penalitate rămasă" value={metrics.penalty.remaining === null ? "Necalculată" : money(metrics.penalty.remaining)} icon="file" />
        {metrics.historicalPenalty !== null && <MetricCard label="Estimare istorică" value={money(metrics.historicalPenalty)} icon="file" />}
      </section>
      <p className="text-sm text-muted">Calcul la {metrics.penaltyReference} · Europe/Bucharest
        {metrics.penalty.missing > 0 && ` · ${metrics.penalty.missing} obligații cu penalități necalculate`}
      </p>
      {metrics.advanceMinor > BigInt(0) && <p>Avans disponibil la data curentă {money(metrics.advanceMinor)}</p>}
      {bank && !bank.confirmed && <p className="p25-notice p25-notice-warning">Sold neconfirmat. {bank.issues.join(". ")}.</p>}
      <DashboardCharts metrics={metrics} selection={selection} />
    </>}
    {summary && <section className="p25-card">
      <div className="p25-chart-head !mb-3"><h2>Date importate</h2><Link className="p25-link text-sm" href="/importuri">Import documente</Link></div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
        {[
          ["Apartamente", summary.apartmentCount], ["Obligații", summary.obligationCount], ["Extrase", summary.statementCount],
          ["Tranzacții", summary.transactionCount], ["Justificative", summary.evidenceCount],
        ].map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
    </section>}
    {(adminAccounts || portalAdmin) && <div id="administrare" className="grid gap-4 scroll-mt-24">
      <h2 className="text-xl font-semibold">Administrare</h2>
      {adminAccounts && <AccountsPanel accounts={adminAccounts} />}
      {portalAdmin && <PortalPanel {...portalAdmin} />}
    </div>}
  </main> });
}
