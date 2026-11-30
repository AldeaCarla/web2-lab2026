import { notFound } from "next/navigation";
import { getAuthorizedContext } from "../../lib/authz";
import { environments } from "../../lib/auth-policy";
import { getAccountsForAdministrator, getPortalAdministration } from "../../lib/account-queries";
import { AppShell } from "../ui/shell";
import { AccountsPanel } from "./accounts-panel";
import { PortalPanel } from "./portal-panel";

export const dynamic = "force-dynamic";

export default async function AdministrationPage() {
  const access = await Promise.all(environments.map(getAuthorizedContext));
  const allowed = environments.filter((_, index) => access[index]?.roles.includes("administrator"));
  if (!allowed.length) notFound();
  const [accounts, portals] = await Promise.all([
    allowed.includes("REAL") ? getAccountsForAdministrator() : null,
    Promise.all(allowed.map(getPortalAdministration)),
  ]);

  return AppShell({ mode: allowed.includes("REAL") ? "REAL" : "DEMO", current: "/admin", children:
    <main className="p25-page">
      <h1>Administrare</h1>
      {accounts && <AccountsPanel accounts={accounts} allowed={allowed} />}
      {portals.map((portal, index) => portal && <PortalPanel key={allowed[index]} environment={allowed[index]} {...portal} />)}
    </main>,
  });
}
