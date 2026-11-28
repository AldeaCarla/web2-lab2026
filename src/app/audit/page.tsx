import Link from "next/link";
import { notFound } from "next/navigation";
import { auditActions, auditDetails, auditScopeLabels, auditScopes } from "../../lib/audit";
import { getAuthorizedContext } from "../../lib/authz";
import { prisma } from "../../lib/prisma";

export const dynamic = "force-dynamic";
const pageSize = 50;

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
  return <main className="mx-auto grid max-w-6xl gap-5 px-5 py-8">
    <Link className="text-sm text-blue-800 underline" href="/">Dashboard</Link>
    <h1 className="text-3xl font-semibold">Jurnal de audit</h1>
    <form action="/audit" className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
      <label className="grid gap-1 text-sm">Acțiune
        <select className="rounded border p-2" name="action" defaultValue={action ?? ""}>
          <option value="">Toate acțiunile</option>
          {auditActions.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <button className="rounded bg-blue-800 px-4 py-2 text-white">Filtrează</button>
    </form>
    <p className="text-sm text-slate-600">Actorul și contul vizat sunt afișate prin ID. Evenimentele istorice au mediu nespecificat.</p>
    {events.length === 0 ? <p>Nu există evenimente pentru selecția curentă.</p> :
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-left text-sm">
          <thead><tr>{["Data", "Utilizator", "Domeniu", "Acțiune", "Detalii"].map((header) =>
            <th key={header} scope="col" className="p-3">{header}</th>)}</tr></thead>
          <tbody>{events.slice(0, pageSize).map((event) => <tr key={event.id} className="border-t align-top">
            <td className="p-3">{date.format(event.createdAt)}</td><td className="p-3 font-mono text-xs">{event.actorId}</td>
            <td className="p-3">{auditScopeLabels[event.scope]}</td>
            <td className="p-3">{auditActions.find(({ code }) => code === event.action)?.label ?? "Eveniment istoric"}</td>
            <td className="p-3"><code className="break-all text-xs">{JSON.stringify({
              ...(event.targetId ? { contVizat: event.targetId } : {}), ...auditDetails(event.action, event.details),
            })}</code></td>
          </tr>)}</tbody>
        </table>
      </div>}
    <nav className="flex gap-4 text-sm" aria-label="Pagini jurnal">
      {page > 1 && <Link className="underline" href={pageLink(page - 1)}>Pagina anterioară</Link>}
      {events.length > pageSize && <Link className="underline" href={pageLink(page + 1)}>Pagina următoare</Link>}
    </nav>
  </main>;
}
