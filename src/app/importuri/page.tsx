import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthorizedContext } from "../../lib/authz";
import { importEnvironment } from "../../lib/imports/scope.mjs";
import { ImportForm } from "./import-form";

export default async function ImportsPage() {
  const context = await getAuthorizedContext(importEnvironment);
  if (!context) redirect("/login");
  if (!context.roles.some((role) => role === "administrator" || role === "casier")) redirect("/forbidden");

  return (
    <main className="mx-auto grid max-w-4xl gap-6 px-5 py-8">
      <Link href="/" className="w-fit text-sm font-semibold text-blue-800 underline">Înapoi la dashboard</Link>
      <div>
        <p className="text-sm font-semibold text-amber-900">DEMO · DATE FICTIVE · BLOC A</p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-950">Import documente</h1>
        <p className="mt-2 text-sm text-slate-700">Alege o listă Excel sau un extras PDF din perioada ianuarie–martie 2026.</p>
      </div>
      <ImportForm />
    </main>
  );
}
