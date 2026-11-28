import { redirect } from "next/navigation";
import { SignOutButton } from "../sign-out-button";
import { getAuthorizedContext } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { loadMemberPortal } from "../../lib/portal/data";

export const dynamic = "force-dynamic";

export default async function MemberPortal() {
  const context = await getAuthorizedContext("REAL");
  if (!context) redirect("/login");
  if (!context.roles.includes("membru")) redirect("/");
  const portal = await loadMemberPortal(context.user.id);
  const date = new Intl.DateTimeFormat("ro-RO", { dateStyle: "medium", timeZone: "UTC" });

  return <main className="mx-auto grid max-w-5xl gap-5 px-5 py-8">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-semibold">Portalul meu</h1>
      <div className="flex items-center gap-4"><a className="text-sm underline" href="/account/password">Parolă</a><SignOutButton /></div>
    </header>
    {!portal ? <p className="rounded-xl border bg-white p-4">Accesul financiar este indisponibil. Contactează administratorul pentru verificarea asocierii.</p> : <>
      <p className="rounded-xl border bg-white p-4"><strong>Apartament:</strong> {portal.apartment}</p>
      <section className="overflow-x-auto rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-semibold">Obligații lunare</h2>
        {portal.obligations.length === 0 ? <p>Nu sunt obligații pentru perioada ta de atribuire.</p> :
          <table className="w-full text-left text-sm">
            <thead><tr>{["Luna", "Datorat", "Achitat", "Rămas", "Penalități"].map((label) =>
              <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
            <tbody>{portal.obligations.map((row, index) => <tr key={index} className="border-t">
              <td className="p-2">{formatDemoPeriod(row.periodStart)}</td><td className="p-2">{formatMinorAsRon(row.amountMinor)}</td>
              <td className="p-2">{formatMinorAsRon(row.paid)}</td><td className="p-2">{formatMinorAsRon(row.remaining)}</td>
              <td className="p-2">Necalculate</td>
            </tr>)}</tbody>
          </table>}
      </section>
      <section className="overflow-x-auto rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-semibold">Plăți alocate obligațiilor tale</h2>
        <p className="mb-3 text-sm text-slate-600">Istoricul afișează plățile din perioada ta de atribuire. Suma achitată din tabelul obligațiilor include toate alocările confirmate pentru obligațiile afișate.</p>
        {portal.payments.length === 0 ? <p>Nu sunt plăți de afișat în perioada ta de atribuire.</p> :
          <table className="w-full text-left text-sm">
            <thead><tr>{["Data", "Sumă", "Luna obligației"].map((label) => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
            <tbody>{portal.payments.map((row, index) => <tr key={index} className="border-t">
              <td className="p-2">{date.format(row.bookedAt)}</td><td className="p-2">{formatMinorAsRon(row.amountMinor)}</td>
              <td className="p-2">{formatDemoPeriod(row.periodStart)}</td>
            </tr>)}</tbody>
          </table>}
      </section>
    </>}
  </main>;
}
