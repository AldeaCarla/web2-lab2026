import type { dashboardMetrics } from "../lib/dashboard-presentation";
import { formatMinorAsRon } from "../lib/demo-dashboard-data";
import { monthLabel } from "../lib/reports/data";

type Metrics = ReturnType<typeof dashboardMetrics>;
const labels = ["Achitate", "Parțial achitate", "Neachitate"];
const colors = ["#39765c", "#b79b65", "#81948a"];
const dots = ["p25-income", "p25-expense", "p25-open"];

export function DashboardCharts({ metrics, selection }: { metrics: Metrics; selection: string }) {
  const total = metrics.counts.reduce((sum, count) => sum + count, 0);
  const paid = total ? metrics.counts[0] / total * 100 : 0;
  const partial = total ? (metrics.counts[0] + metrics.counts[1]) / total * 100 : 0;
  const zero = BigInt(0);
  const max = metrics.series.reduce((largest, { bank }) => {
    if (!bank) return largest;
    return [bank.credits, bank.debits].reduce((maximum, value) => value > maximum ? value : maximum, largest);
  }, zero);
  const width = (value: bigint) => max > zero ? Number(value * BigInt(1000) / max) / 10 + "%" : "0%";

  return <div className="p25-charts">
    <section className="p25-card">
      <div className="p25-chart-head">
        <h2>Încasări și cheltuieli</h2>
        <div className="p25-legend"><span><i className="p25-dot p25-income" /> Încasări</span><span><i className="p25-dot p25-expense" /> Cheltuieli</span></div>
      </div>
      {metrics.series.length ? <ul className="p25-bars">
        {metrics.series.map(({ month, bank }) => <li key={month} className="p25-bar-row" aria-current={month === selection ? "true" : undefined}>
          <strong>{monthLabel(month)}</strong>
          {bank ? <div className="p25-bar-pair">
            <div className="p25-bar-track"><i className="p25-income" style={{ width: width(bank.credits) }} aria-hidden="true" /><span><span className="sr-only">Încasări </span>{formatMinorAsRon(bank.credits)}</span></div>
            <div className="p25-bar-track"><i className="p25-expense" style={{ width: width(bank.debits) }} aria-hidden="true" /><span><span className="sr-only">Cheltuieli </span>{formatMinorAsRon(bank.debits)}</span></div>
          </div> : <span className="text-muted">Extras indisponibil</span>}
        </li>)}
      </ul> : <p className="text-sm text-muted">Graficul va fi disponibil după importul extraselor.</p>}
    </section>
    <section className="p25-card">
      <div className="p25-chart-head"><h2>Situația obligațiilor</h2></div>
      {total ? <div className="p25-donut-layout">
        <div className="p25-donut" aria-hidden="true"
          style={{ background: `conic-gradient(${colors[0]} 0 ${paid}%, ${colors[1]} ${paid}% ${partial}%, ${colors[2]} ${partial}% 100%)` }}>
          <div><strong>{total}</strong><small>obligații</small></div>
        </div>
        <dl className="p25-donut-labels">
          {labels.map((label, index) => <div key={label}><dt className="flex items-center gap-2"><i className={`p25-dot ${dots[index]}`} />{label}</dt><dd className="font-semibold tabular-nums">{metrics.counts[index]}</dd></div>)}
        </dl>
      </div> : <p className="text-sm text-muted">Nu sunt obligații pentru perioada selectată.</p>}
    </section>
  </div>;
}
