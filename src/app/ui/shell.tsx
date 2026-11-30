import { permits } from "../../lib/auth-policy";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAuthorizedContext, type AppEnvironment, type AppRole } from "../../lib/authz";
import { reportAssociation } from "../../lib/reports/data";
import { SignOutButton } from "../sign-out-button";
import { MobileMenu } from "./mobile-menu";
import { Icon, type IconName } from "./icons";

type Mode = AppEnvironment | "AUDIT";
type Item = { href: string; label: string; icon: IconName };

export async function AppShell({ children, current, mode }: { children: ReactNode; current: string; mode: Mode }) {
  const [demo, real] = await Promise.all([getAuthorizedContext("DEMO"), getAuthorizedContext("REAL")]);
  const demoRoles: AppRole[] = demo?.roles ?? [];
  const realRoles: AppRole[] = real?.roles ?? [];
  const staff = (roles: AppRole[]) => permits(roles, "read");
  const groups: { label: string; items: Item[] }[] = [];
  if (staff(demoRoles)) groups.push({ label: "Spațiu DEMO", items: [
    { href: "/", label: "Dashboard", icon: "home" },
    ...(permits(demoRoles, "operate") ? [{ href: "/importuri", label: "Import documente", icon: "upload" as const }] : []),
    { href: "/reconciliere", label: "Reconciliere", icon: "compare" },
    { href: "/finante", label: "Obligații și cheltuieli", icon: "chart" },
    { href: "/rapoarte", label: "Rapoarte", icon: "file" },
  ] });
  if (staff(realRoles)) groups.push({ label: "Spațiu REAL", items: [
    { href: "/real/reconciliere", label: "Reconciliere", icon: "compare" },
    { href: "/real/finante", label: "Obligații și cheltuieli", icon: "chart" },
    { href: "/real/rapoarte", label: "Rapoarte", icon: "file" },
  ] });
  if (realRoles.includes("membru")) groups.push({ label: "Membru", items: [{ href: "/portal", label: "Portalul meu", icon: "building" }] });
  if (demoRoles.includes("membru")) groups.push({ label: "Membru DEMO", items: [{ href: "/demo/portal", label: "Portalul meu", icon: "building" }] });
  const account: Item[] = [];
  if (demoRoles.includes("administrator") || realRoles.includes("administrator")) {
    account.push({ href: "/admin", label: "Conturi și asocieri", icon: "users" });
  }
  if (demoRoles.includes("administrator") || realRoles.includes("administrator")) account.push({ href: "/audit", label: "Jurnal de audit", icon: "shield" });
  if (realRoles.length || demoRoles.length) account.push({ href: "/account/password", label: "Schimbă parola", icon: "key" });
  if (account.length) groups.push({ label: realRoles.includes("membru") ? "Cont" : "Administrare și cont", items: account });

  function navigation() {
    return <nav aria-label="Navigare principală" className="p25-navigation">
      {groups.map(group => <div key={group.label} className="p25-nav-group">
        <p>{group.label}</p>
        {group.items.map(item => <Link key={item.href} href={item.href} prefetch={item.href.endsWith("/portal") ? false : undefined}
          aria-current={item.href === current ? "page" : undefined}>
          <Icon name={item.icon} size={18} /><span>{item.label}</span>
        </Link>)}
      </div>)}
    </nav>;
  }
  const environment = mode === "DEMO" || mode === "REAL" ? mode : null;
  const auditLabel = [demoRoles.includes("administrator") ? "DEMO" : "", realRoles.includes("administrator") ? "REAL" : ""].filter(Boolean).join(" / ");
  const title = environment ? reportAssociation(environment) ?? "P25" : "P25";
  const role = environment === "DEMO" ? demoRoles[0] : realRoles[0] ?? demoRoles[0];
  const roleLabel = role && { administrator: "Administrator", casier: "Casier", cenzor: "Cenzor", membru: "Membru" }[role];

  return <div className="p25-app">
    <a className="p25-skip" href="#continut">Mergi la conținut</a>
    <aside className="p25-sidebar">
      <div className="p25-brand"><span className="p25-brand-mark"><Icon name="building" size={25} /></span><div><strong>P25</strong><small>Administrare asociație</small></div></div>
      {navigation()}
    </aside>
    <div className="p25-workspace">
      <header className="p25-topbar">
        <div className="p25-top-context">
          <MobileMenu>{navigation()}</MobileMenu>
          <div className="min-w-0"><strong className="p25-association block">{title}</strong>{roleLabel && <small className="block">{roleLabel}</small>}</div>
        </div>
        <div className="p25-top-actions">
          {environment && <span className={environment === "DEMO" ? "p25-badge p25-demo" : "p25-badge p25-real"}>
            {environment === "DEMO" ? "DEMO · Date fictive" : "REAL"}
          </span>}
          {!environment && auditLabel && <span className="p25-badge p25-real">{auditLabel}</span>}
          <SignOutButton />
        </div>
      </header>
      <div id="continut" tabIndex={-1} className="p25-content">{children}</div>
    </div>
  </div>;
}
