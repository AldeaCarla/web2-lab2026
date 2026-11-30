"use client";

import { authRoles, environments, type Environment } from "../../lib/auth-policy";
import { FormEvent, useState } from "react";
import { disableUser, inviteUser, updateUserRole } from "../actions/auth-admin";

type Account = { id: string; email: string; displayName: string | null; disabledAt: Date | null; ownAccount: boolean; grants: { environment: Environment; role: string }[] };

export function AccountsPanel({ accounts, allowed }: { accounts: Account[]; allowed: Environment[] }) {
  const [message, setMessage] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setInviteUrl("");
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const created = await inviteUser(String(form.get("email")), String(form.get("role")), form.getAll("environment"));
      setInviteUrl(`${location.origin}/accept-invitation?token=${encodeURIComponent(created.token)}`);
      setMessage("Invitație creată. Copiază linkul și transmite-l persoanei invitate.");
      element.reset();
    } catch {
      setMessage("Invitația nu a putut fi creată.");
    } finally { setBusy(false); }
  }

  async function changeRole(account: Account, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try { await updateUserRole(account.id, String(form.get("role")), form.getAll("environment")); location.reload(); }
    catch { setMessage("Rolul nu a putut fi schimbat. Verifică limita administratorilor și regulile pentru propriul cont."); }
  }

  async function deactivate(account: Account) {
    try { await disableUser(account.id); location.reload(); }
    catch { setMessage("Contul nu a putut fi dezactivat."); }
  }

  return <section className="grid gap-5 p25-card">
    <div><h2 className="text-lg font-semibold">Conturi și invitații</h2><p className="mt-1 text-sm text-slate-600">Linkurile expiră după 48 de ore. Transmite-le printr-un canal sigur.</p></div>
    <form className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_160px_auto_auto]" onSubmit={submitInvite}>
      <input aria-label="E-mail invitat" required type="email" name="email" placeholder="adresa@exemplu.ro" className="p25-field" />
      <RoleSelect label="Rol invitat" value="membru" />
      <EnvironmentFields allowed={allowed} />
      <button disabled={busy} className="p25-button">Creează invitația</button>
    </form>
    {message ? <p role="status" className="break-all text-sm text-slate-700">{message}{inviteUrl ? <><br /><a className="underline" href={inviteUrl}>{inviteUrl}</a></> : null}</p> : null}
    <ul className="divide-y divide-slate-100">
      {accounts.map((account) => <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-medium">{account.displayName || account.email}</p><p className="text-xs text-slate-500">{account.email}{account.disabledAt ? " · dezactivat" : ""}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex flex-wrap items-center gap-2" onSubmit={event => void changeRole(account, event)}>
            <fieldset className="flex flex-wrap items-center gap-2" disabled={account.ownAccount || Boolean(account.disabledAt) || account.grants.some(grant => !allowed.includes(grant.environment))}>
              <RoleSelect label={`Rol pentru ${account.email}`} value={account.grants[0]?.role} />
              <EnvironmentFields allowed={allowed} selected={account.grants.map(grant => grant.environment)} />
              <button className="p25-secondary">Salvează</button>
            </fieldset>
          </form>
          {!account.ownAccount && !account.disabledAt && account.grants.every(grant => allowed.includes(grant.environment)) &&
            <button onClick={() => void deactivate(account)} className="p25-secondary">Dezactivează</button>}
        </div>
      </li>)}
    </ul>
  </section>;
}

function RoleSelect({ label, value }: { label: string; value?: string }) {
  const labels = { administrator: "Administrator", casier: "Casier", cenzor: "Cenzor", membru: "Membru" };
  return <select aria-label={label} name="role" defaultValue={value ?? ""} required className="p25-field text-sm">
    <option value="" disabled>Alege rolul</option>
    {authRoles.map(role => <option key={role} value={role}>{labels[role]}</option>)}
  </select>;
}

function EnvironmentFields({ allowed, selected = [] }: { allowed: Environment[]; selected?: Environment[] }) {
  return <fieldset className="flex flex-wrap gap-3 text-sm">
    <legend>Medii acordate</legend>
    {environments.filter(environment => allowed.includes(environment) || selected.includes(environment)).map(environment =>
      <label key={environment} className="flex items-center gap-1">
        <input type="checkbox" className="accent-forest" name="environment" value={environment} defaultChecked={selected.includes(environment)} />
        {environment}
      </label>)}
  </fieldset>;
}
