"use client";

import { FormEvent, useState } from "react";
import { disableUser, inviteUser, updateUserRole } from "../actions/auth-admin";

type Account = { id: string; email: string; displayName: string | null; disabledAt: Date | null; roles: string[] };

export function AccountsPanel({ accounts }: { accounts: Account[] }) {
  const [message, setMessage] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setInviteUrl("");
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const created = await inviteUser(String(form.get("email")), String(form.get("role")));
      setInviteUrl(`${location.origin}/accept-invitation?token=${encodeURIComponent(created.token)}`);
      setMessage("Invitație creată. Copiază linkul și transmite-l persoanei invitate.");
      element.reset();
    } catch {
      setMessage("Invitația nu a putut fi creată.");
    } finally { setBusy(false); }
  }

  async function changeRole(account: Account, role: string) {
    try { await updateUserRole(account.id, role); location.reload(); }
    catch { setMessage("Rolul nu a putut fi schimbat. Verifică limita administratorilor și regulile pentru propriul cont."); }
  }

  async function deactivate(account: Account) {
    try { await disableUser(account.id); location.reload(); }
    catch { setMessage("Contul nu a putut fi dezactivat."); }
  }

  return <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div><h2 className="text-lg font-semibold">Conturi și invitații</h2><p className="mt-1 text-sm text-slate-600">Linkurile expiră după 48 de ore. Transmite-le printr-un canal sigur.</p></div>
    <form className="grid gap-3 sm:grid-cols-[1fr_180px_auto]" onSubmit={submitInvite}>
      <input aria-label="E-mail invitat" required type="email" name="email" placeholder="adresa@exemplu.ro" className="rounded-lg border p-3" />
      <select aria-label="Rol invitat" name="role" className="rounded-lg border p-3"><option value="membru">Membru</option><option value="casier">Casier</option><option value="administrator">Administrator</option></select>
      <button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white">Creează invitația</button>
    </form>
    {message ? <p role="status" className="break-all text-sm text-slate-700">{message}{inviteUrl ? <><br /><a className="underline" href={inviteUrl}>{inviteUrl}</a></> : null}</p> : null}
    <ul className="divide-y divide-slate-100">
      {accounts.map((account) => <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-medium">{account.displayName || account.email}</p><p className="text-xs text-slate-500">{account.email}{account.disabledAt ? " · dezactivat" : ""}</p></div>
        <div className="flex items-center gap-2">
          <select aria-label={`Rol pentru ${account.email}`} disabled={Boolean(account.disabledAt)} value={account.roles[0] ?? "membru"} onChange={(event) => void changeRole(account, event.target.value)} className="rounded-lg border p-2 text-sm">
            <option value="administrator">Administrator</option><option value="casier">Casier</option><option value="membru">Membru</option>
          </select>
          {!account.disabledAt ? <button onClick={() => void deactivate(account)} className="rounded-lg border px-3 py-2 text-sm">Dezactivează</button> : null}
        </div>
      </li>)}
    </ul>
  </section>;
}
