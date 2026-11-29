import { AppShell } from "../ui/shell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auditActions, auditDetails, auditScopeLabels, auditScopes } from "../../lib/audit";
import { formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { getAuthorizedContext } from "../../lib/authz";
import { prisma } from "../../lib/prisma";

export const dynamic = "force-dynamic";
const pageSize = 50;

const moneyLabels = {
  amountMinor: "Sumă",
  grossMinor: "Penalitate calculată",
  remainingMinor: "Penalitate rămasă",
} as const;

function financialDetails(details: Record<string, unknown>) {
  const fields: { label: string; value: string }[] = Object.entries(moneyLabels).flatMap(([key, label]) => {
    const value = details[key];
    return typeof value === "string" && /^-?\d+$/.test(value)
      ? [{ label, value: formatMinorAsRon(BigInt(value)) }]
      : [];
  });
  for (const [key, label] of [["dailyBasisPoints", "Procent zilnic"], ["capBasisPoints", "Plafon"]] as const) {
    const rate = details[key];
    if (typeof rate === "number" && Number.isInteger(rate)) {
      const percent = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 2 }).format(rate / 100);
      fields.push({ label, value: `${percent}%` });
    }
  }
  if (typeof details.graceDays === "number") {
    fields.push({ label: "Grație", value: `${details.graceDays} ${details.graceDays === 1 ? "zi" : "zile"}` });
  }
  if (typeof details.startsOn === "string") fields.push({ label: "Intrare în vigoare", value: details.startsOn });
  return fields;
}

export default async function AuditPage({ searchParams }: {
  searchParams: Promise<{ action?: string | string[]; page?: string | string[] }>;
}) {
  const [demo, real] = await Promise.all([getAuthorizedContext("DEMO"), getAuthorizedContext("REAL")]);
  const scopes = auditScopes(Boolean(demo?.roles.includes("administrator")), Boolean(real?.roles.includes("administrator")));
  if (!scopes.length) notFound();

  const query = await searchParams;
  const action = auditActions.find(({ code }) => code === query.action)?.code;
  const page = typeof query.page === "string" && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1;
  const events = await prisma.authAuditEvent.findMany({
    where: { scope: { in: scopes }, action },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize + 1,
    select: { id: true, createdAt: true, actorId: true, targetId: true, scope: true, action: true, details: true },
  });
  const pageLink = (value: number) => "/audit?" + new URLSearchParams({ ...(action ? { action } : {}), page: String(value) });
  const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Bucharest" });
  return AppShell({ current: "/audit", mode: "AUDIT", children: <main className="p25-page">
    <h1>Jurnal de audit</h1>
    <form action="/audit" className="flex flex-wrap items-end gap-3 p25-card">
      <label className="grid gap-1 text-sm">Acțiune
        <select className="rounded border p-2" name="action" defaultValue={action ?? ""}>
          <option value="">Toate acțiunile</option>
          {auditActions.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <button className="p25-button">Filtrează</button>
    </form>
    <p className="text-sm text-muted">Actorul și contul vizat sunt afișate prin ID. Evenimentele istorice au mediu nespecificat.</p>
    {events.length === 0 ? <p>Nu există evenimente pentru selecția curentă.</p> :
      <div className="overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Tabel">
        <table className="w-full text-left text-sm">
          <thead><tr>{["Data", "Utilizator", "Domeniu", "Acțiune", "Detalii"].map((header) =>
            <th key={header} scope="col" className="p-3">{header}</th>)}</tr></thead>
          <tbody>{events.slice(0, pageSize).map((event) => {
            const details = { ...(event.targetId ? { contVizat: event.targetId } : {}), ...auditDetails(event.action, event.details) };
            const financial = financialDetails(details);
            return <tr key={event.id} className="border-t align-top">
              <td className="p-3">{date.format(event.createdAt)}</td><td className="p-3 font-mono text-xs">{event.actorId}</td>
              <td className="p-3">{auditScopeLabels[event.scope]}</td>
              <td className="p-3">{auditActions.find(({ code }) => code === event.action)?.label ?? "Eveniment istoric"}</td>
              <td className="p-3">
                {financial.length > 0 && <dl className="grid gap-1 text-sm">
                  {financial.map(({ label, value }) => <div key={label} className="flex flex-wrap gap-x-2">
                    <dt>{label}</dt><dd className="whitespace-nowrap font-medium">{value}</dd>
                  </div>)}
                </dl>}
                {Object.keys(details).length > 0 && <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-forest">Detalii tehnice</summary>
                  <code className="break-all text-xs">{JSON.stringify(details)}</code>
                </details>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    <nav className="flex gap-4 text-sm" aria-label="Pagini jurnal">
      {page > 1 && <Link className="underline" href={pageLink(page - 1)}>Pagina anterioară</Link>}
      {events.length > pageSize && <Link className="underline" href={pageLink(page + 1)}>Pagina următoare</Link>}
    </nav>
  </main> });
}
