import { bankImportsEnabled } from "../../lib/imports/bank/activation";
import { AppShell } from "../ui/shell";
import { redirect } from "next/navigation";
import { getAuthorizedContext } from "../../lib/authz";
import { importEnvironment } from "../../lib/imports/scope.mjs";
import { ImportForm } from "./import-form";

export default async function ImportsPage() {
  const context = await getAuthorizedContext(importEnvironment);
  if (!context) redirect("/login");
  if (!context.roles.some((role) => role === "administrator" || role === "casier")) redirect("/forbidden");

  const bankFormats = bankImportsEnabled();
  return AppShell({ current: "/importuri", mode: "DEMO", children: <main className="p25-page">
      <div>
        <p className="text-sm font-semibold text-amber-900">DEMO · DATE FICTIVE</p>
        <h1>Import documente</h1>
        <p className="mt-2 text-sm text-slate-700">{bankFormats ? "Alege un document didactic Bloc A sau un extras sintetic P25 pentru un cont de test configurat." : "Alege o listă Excel sau un extras PDF din perioada ianuarie–martie 2026."}</p>
      </div>
      <ImportForm bankFormatsEnabled={bankFormats} />
    </main> });
}
