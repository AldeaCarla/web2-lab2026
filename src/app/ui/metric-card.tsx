import { Icon, type IconName } from "./icons";

export function MetricCard({ label, value, icon, detail, featured = false }: {
  label: string; value: string; icon: IconName; detail?: string; featured?: boolean;
}) {
  return <article className={`p25-card ${featured ? "p25-metric-dark" : ""}`}>
    <div className="p25-metric-top"><span>{label}</span><span className="p25-metric-icon"><Icon name={icon} size={17} /></span></div>
    <p className="p25-metric-value">{value}</p>
    {detail && <p className={`mt-1 text-xs leading-relaxed ${featured ? "text-white/85" : "text-muted"}`}>{detail}</p>}
  </article>;
}
