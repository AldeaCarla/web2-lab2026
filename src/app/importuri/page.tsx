import { AppShell } from "../ui/shell";
import { redirect } from "next/navigation";
import { getAuthorizedContext } from "../../lib/authz";
import { importEnvironment } from "../../lib/imports/scope.mjs";
import { ImportForm } from "./import-form";

export default async function ImportsPage() {
  const context = await getAuthorizedContext(importEnvironment);
  if (!context) redirect("/login");
  if (!context.roles.some((role) => role === "administrator" || role === "casier")) redirect("/forbidden");

  return AppShell({ current: "/importuri", mode: "DEMO", children: <main className="p25-page">
      <div>
        <p className="text-sm font-semibold text-amber-900">DEMO · DATE FICTIVE · BLOC A</p>
        <h1>Import documente</h1>
        <p className="mt-2 text-sm text-slate-700">Alege o listă Excel sau un extras PDF din perioada ianuarie–martie 2026.</p>
      </div>
      <ImportForm />
    </main> });
}
