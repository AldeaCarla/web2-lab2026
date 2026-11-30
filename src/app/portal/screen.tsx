import { notFound, redirect } from "next/navigation";
import { getAuthorizedContext, type AppEnvironment } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { loadMemberPortal } from "../../lib/portal/data";
import { memberTotals } from "../../lib/dashboard-presentation";
import { AppShell } from "../ui/shell";
import { MetricCard } from "../ui/metric-card";

import { dueNotice } from "../../lib/portal/notices";
import { reportMonth } from "../../lib/reports/model";

export async function MemberPortal({ environment }: { environment: AppEnvironment }) {
  const context = await getAuthorizedContext(environment);
  if (!context) {
    if (await getAuthorizedContext(environment === "REAL" ? "DEMO" : "REAL")) notFound();
    redirect("/login");
  }
  if (!context.roles.includes("membru")) notFound();
  const now = new Date();
  const portal = await loadMemberPortal(context.user.id, now, environment);
  const notices = portal?.obligations.flatMap(row => {
    const notice = dueNotice(row.dueAt, row.remaining, now);
    return notice && row.dueAt ? [{ notice, month: row.periodStart, dueAt: row.dueAt }] : [];
  }) ?? [];
  const totals = portal ? memberTotals(portal.obligations) : null;
  const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeZone: "UTC" });

  return AppShell({ mode: environment, current: environment === "REAL" ? "/portal" : "/demo/portal", children: <main className="p25-page">
    <header>
      <h1>Portalul meu</h1>
      {portal && <p className="p25-subtitle">{portal.apartment}</p>}
    </header>
    {!portal || !totals ? <p className="p25-card p25-notice-warning">Accesul financiar este indisponibil. Contactează administratorul pentru verificarea asocierii.</p> : <>
      <section className="p25-member-metrics" aria-label="Sumarul obligațiilor">
        <MetricCard featured label="Principal rămas de plată" value={portal.obligations.length ? formatMinorAsRon(totals.remaining) : "Indisponibil"} icon="file" />
        <MetricCard label="Total achitat" value={portal.obligations.length ? formatMinorAsRon(totals.paid) : "Indisponibil"} icon="down" />
        <MetricCard label="Avans disponibil" value={formatMinorAsRon(portal.advance)} icon="chart" />
      </section>
      {notices.length > 0 && <section className="p25-card p25-notice-warning">
        <h2 className="font-semibold">Notificări de scadență</h2>
        <ul className="mt-2 grid gap-1">{notices.map(({ notice, month, dueAt }, index) =>
          <li key={index}>{notice} · {formatDemoPeriod(month)} · {date.format(dueAt)}</li>)}</ul>
      </section>}
      <section className="p25-card">
        <h2 className="mb-4 text-lg font-semibold">Obligații lunare</h2>
        {portal.obligations.length === 0 ? <p className="text-sm text-muted">Nu sunt obligații pentru perioada ta de atribuire.</p> :
          <div className="p25-member-ledger overflow-x-auto rounded-lg border border-sage" role="region" aria-label="Tabel obligații lunare">
            <table className="text-sm" role="table">
              <thead role="rowgroup"><tr role="row">{["Luna", "Scadență", "Datorat", "Achitat", "Rămas", "Penalități", "PDF"].map(label => <th key={label} scope="col" role="columnheader">{label}</th>)}</tr></thead>
              <tbody role="rowgroup">{portal.obligations.map((row, index) => <tr key={index} role="row">
                <th scope="row" role="rowheader" className="font-medium capitalize whitespace-nowrap">{formatDemoPeriod(row.periodStart)}</th>
                <td role="cell" data-label="Scadență">{row.dueAt ? date.format(row.dueAt) : "Nespecificată"}</td>
                <td role="cell" data-label="Datorat" className="whitespace-nowrap">{formatMinorAsRon(row.amountMinor)}</td><td role="cell" data-label="Achitat" className="whitespace-nowrap">{formatMinorAsRon(row.paid)}</td>
                <td role="cell" data-label="Rămas"><span className={`p25-status ${row.remaining === BigInt(0) ? "p25-status-good" : row.paid > BigInt(0) ? "p25-status-partial" : "p25-status-open"}`}>{formatMinorAsRon(row.remaining)}<span className="sr-only"> · {row.status}</span></span></td>
                <td role="cell" data-label="Penalități" className="text-muted">{row.penalty.remaining === null ? "Necalculată" : formatMinorAsRon(row.penalty.remaining)}</td>
                <td role="cell" data-label="PDF"><a className="underline" aria-label={`Descarcă PDF pentru ${formatDemoPeriod(row.periodStart)}`} href={`/api/portal/${environment.toLowerCase()}/pdf?luna=${reportMonth(row.periodStart)}`}>Descarcă</a></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
      <section className="p25-card">
        <h2 className="text-lg font-semibold">Plăți alocate obligațiilor tale</h2>
        <p className="p25-subtitle mb-4">Istoricul afișează plățile din perioada ta de atribuire. Totalul achitat include toate alocările confirmate pentru obligațiile afișate.</p>
        {portal.payments.length === 0 ? <p className="text-sm text-muted">Nu sunt plăți de afișat în perioada ta de atribuire.</p> :
          <div className="overflow-x-auto rounded-lg border border-sage" tabIndex={0} role="region" aria-label="Istoricul plăților">
            <table className="text-sm">
              <thead><tr>{["Data", "Sumă", "Luna obligației"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{portal.payments.map((row, index) => <tr key={index}>
                <td className="whitespace-nowrap">{date.format(row.bookedAt)}</td><td className="whitespace-nowrap">{formatMinorAsRon(row.amountMinor)}</td>
                <td className="capitalize">{formatDemoPeriod(row.periodStart)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
    </>}
  </main> });
}
