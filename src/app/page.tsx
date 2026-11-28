import {
  formatDemoPeriod,
  formatMinorAsRon,
  getDemoDashboardSummary,
} from "../lib/demo-dashboard-data";
import { getAuthorizedContext } from "../lib/authz";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "./sign-out-button";
import { getAccountsForAdministrator, getPortalAdministration } from "../lib/account-queries";
import { PortalPanel } from "./admin/portal-panel";
import { AccountsPanel } from "./admin/accounts-panel";
import { canReconcile } from "../lib/reconciliation/access";

export const dynamic = "force-dynamic";

function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-100 px-3 py-2 text-xs font-bold tracking-wide text-amber-950">
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-600" />
      DEMO · DATE FICTIVE
    </span>
  );
}

function DashboardFrame({ children, demoReports }: { children: React.ReactNode; demoReports: boolean }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="hidden border-r border-slate-200 bg-white px-5 py-7 lg:flex lg:flex-col lg:gap-8">
        <div className="text-xs font-bold tracking-[0.15em] text-slate-600">
          ASOCIAȚIE · ADMINISTRARE
        </div>
        <DemoBadge />
        <nav aria-label="Navigare principală" className="grid gap-2 text-sm">
          <a aria-current="page" className="rounded-xl bg-blue-50 px-4 py-3 font-semibold text-blue-800" href="#dashboard">
            Dashboard
          </a>
          <Link className="rounded-xl px-4 py-3 text-slate-700 hover:bg-slate-100" href="/importuri">Import documente</Link>
          <Link className="rounded-xl px-4 py-3 text-slate-700 hover:bg-slate-100" href="/reconciliere">Reconciliere</Link>
          <Link className="rounded-xl px-4 py-3 text-slate-700 hover:bg-slate-100" href="/finante">Obligații și cheltuieli</Link>
          <span className="rounded-xl px-4 py-3 text-slate-500">Apartamente</span>
          {demoReports && <Link className="rounded-xl px-4 py-3 text-slate-700 hover:bg-slate-100" href="/rapoarte">Rapoarte</Link>}
        </nav>
        <p className="mt-auto rounded-xl bg-amber-50 p-4 text-xs leading-5 text-amber-950">
          Mediul activ este <strong>DEMO</strong>. Toate datele afișate sunt fictive.
        </p>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-8 lg:justify-end">
          <span className="text-xs font-bold tracking-[0.12em] text-slate-600 lg:hidden">
            ASOCIAȚIE · ADMINISTRARE
          </span>
          <div className="flex items-center gap-3"><DemoBadge /><a className="text-sm underline" href="/account/password">Parolă</a><SignOutButton /></div>
        </header>
        {children}
      </div>
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-medium text-slate-600">{label}</h2>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
      {detail ? <p className="mt-2 text-xs leading-5 text-slate-500">{detail}</p> : null}
    </article>
  );
}

export default async function Home() {
  const context = await getAuthorizedContext("DEMO");
  if (!context || context.roles.includes("membru")) {
    const real = await getAuthorizedContext("REAL");
    if (real?.roles.includes("membru")) redirect("/portal");
    redirect("/login");
  }
  const [adminAccounts, realReconciliation, portalAdmin] = await Promise.all([
    context.roles.includes("administrator") ? getAccountsForAdministrator() : null,
    canReconcile("REAL"),
    context.roles.includes("administrator") ? getPortalAdministration() : null,
  ]);
  const demoReports = context.roles.some((role) => role === "administrator" || role === "casier");
  let summary;

  try {
    summary = await getDemoDashboardSummary();
  } catch {
    return (
      <DashboardFrame demoReports={demoReports}>
        <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 py-8 sm:px-8" id="dashboard">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Dashboard administrator</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Datele DEMO nu sunt disponibile</h1>
          </div>
          <section aria-live="polite" className="rounded-2xl border border-red-200 bg-white p-6 text-sm leading-6 text-red-900">
            Nu am putut citi sumarul din baza de date. Valorile financiare nu sunt afișate.
          </section>
        </main>
      </DashboardFrame>
    );
  }

  const isEmpty = summary.apartmentCount === 0 && summary.obligationCount === 0;

  return (
    <DashboardFrame demoReports={demoReports}>
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-5 py-8 sm:px-8" id="dashboard">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">
              Dashboard administrator
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sumar DEMO</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Valorile de mai jos sunt agregate din înregistrările DEMO din baza de date.
            </p>
          </div>
          <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            Extrase înregistrate: <strong className="text-slate-950">{summary.statementCount}</strong>
            <span aria-hidden="true"> · </span>
            Tranzacții înregistrate: <strong className="text-slate-950">{summary.transactionCount}</strong>
          </p>
        </div>

        {isEmpty ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-600">
            Nu există încă apartamente DEMO. Pregătește Blocul A folosind seed-ul Etapei 5.
          </section>
        ) : null}

        {(context.roles.includes("administrator") || adminAccounts) &&
          <Link href="/audit" className="text-sm font-semibold text-blue-800 underline">Jurnal de audit</Link>}
        {adminAccounts ? <AccountsPanel accounts={adminAccounts} /> : null}
        {portalAdmin && <PortalPanel {...portalAdmin} />}

        <section aria-label="Sumar obligații DEMO" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Apartamente DEMO" value={String(summary.apartmentCount)} />
          <Metric label="Obligații DEMO" value={String(summary.obligationCount)} />
          <Metric label="Perioade cu obligații" value={String(summary.periodCount)} />
          <Metric
            label="Principal total al obligațiilor"
            value={formatMinorAsRon(summary.totalObligationMinor)}
            detail="Sumă calculată din amountMinor; nu reprezintă restanțe sau sold rămas."
          />
        </section>

        <div className="grid gap-4 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-950">Obligații pe perioadă</h2>
              <span className="text-xs text-slate-500">Sume în RON</span>
            </div>
            {summary.obligationsByPeriod.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {summary.obligationsByPeriod.map((period) => (
                  <li className="flex items-center justify-between gap-4 py-3 text-sm" key={period.periodStart.toISOString()}>
                    <span className="font-medium capitalize text-slate-800">{formatDemoPeriod(period.periodStart)}</span>
                    <span className="text-right text-slate-600">
                      {period.count} obligații · {formatMinorAsRon(period.totalMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-600">Nu există obligații DEMO de afișat.</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-950">Importuri Bloc A</h2>
              <div className="flex flex-wrap gap-3 text-sm font-semibold text-blue-800 underline">
                <Link href="/importuri">Import documente</Link>
                <Link href="/reconciliere">Reconciliere DEMO</Link>
                {realReconciliation && <Link href="/real/reconciliere">Reconciliere REAL</Link>}
              </div>
            </div>
            <dl className="mt-4 grid gap-3 text-sm">
              <div className="flex justify-between gap-2"><dt>Documente justificative</dt><dd>{summary.evidenceCount}</dd></div>
              <div className="flex justify-between gap-2"><dt>Încasări totale</dt><dd>{formatMinorAsRon(summary.creditsMinor)}</dd></div>
              <div className="flex justify-between gap-2">
                <dt>Ultimul sold final importat</dt>
                <dd>{summary.closingBalanceMinor === null ? "—" : formatMinorAsRon(summary.closingBalanceMinor)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-950">Obligații și cheltuieli</h2>
          <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-blue-800 underline">
            <Link href="/finante">Obligații și cheltuieli DEMO</Link>
            {realReconciliation && <Link href="/real/finante">Obligații și cheltuieli REAL</Link>}
            {demoReports && <Link href="/rapoarte">Rapoarte DEMO</Link>}
            {realReconciliation && <Link href="/real/rapoarte">Rapoarte REAL</Link>}
          </div>
        </section>
      </main>
    </DashboardFrame>
  );
}
