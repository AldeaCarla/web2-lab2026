"use client";

import { useState } from "react";
import { managePortal } from "../actions/portal-admin";

type Choice = { id: string; label: string };
type Account = {
  id: string;
  label: string;
  memberId?: string;
  assignments: { id: string; label: string; from: string; to: string | null }[];
};

export function PortalPanel({ accounts, apartments, members, environment }: { accounts: Account[]; apartments: Choice[]; members: Choice[]; environment: "DEMO" | "REAL" }) {
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const account = accounts.find(({ id }) => id === selected);
  const field = "p25-field";
  const button = "p25-secondary";

  async function save(form: FormData) {
    if (!account) return;
    setBusy(true);
    setMessage("");
    form.set("userId", account.id);
    try {
      const result = await managePortal(environment, form);
      setMessage(result.error ?? "Asocierea a fost actualizată.");
    } catch {
      setMessage("Asocierea nu a putut fi actualizată.");
    } finally { setBusy(false); }
  }

  return <section className="grid gap-3 p25-card">
    <h2 className="text-lg font-semibold">Acces la portal · {environment}</h2>
    <label className="grid gap-1 text-sm">Cont de membru
      <select className={field} value={selected} onChange={(event) => { setSelected(event.target.value); setMessage(""); }}>
        <option value="">Alege contul după verificarea identității</option>
        {accounts.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    {account && <div key={account.id} className="grid gap-4">
      <form action={save} className="grid gap-3 border-t pt-3">
        <input type="hidden" name="operation" value="assign" />
        {account.memberId ? <input type="hidden" name="memberId" value={account.memberId} /> :
          <label className="grid gap-1 text-sm">Membru
            <select className={field} name="memberId">
              <option value="">Creează membru {environment} cu numele contului</option>
              {members.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>}
        <label className="grid gap-1 text-sm">Apartament {environment}
          <select className={field} name="apartmentId" required>
            <option value="">Alege apartamentul</option>
            {apartments.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Prima zi a atribuirii<input className={field} name="validFrom" type="date" required /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="replace" /> Încheie atribuirile anterioare ale apartamentului sau membrului la această dată</label>
        <button className={button} disabled={busy}>Salvează asocierea</button>
      </form>
      {account.assignments.map(({ id, label, from, to }) =>
        <form action={save} key={id} className="flex flex-wrap items-end gap-3 border-t pt-3">
          <input type="hidden" name="operation" value="end" />
          <input type="hidden" name="assignmentId" value={id} />
          <p className="text-sm">{label} · {from} – {to ?? "în curs"}</p>
          <label className="grid gap-1 text-sm">Prima zi fără acces<input className={field} name="validTo" type="date" required /></label>
          <button className={button} disabled={busy}>Încheie atribuirea</button>
        </form>)}
      {account.memberId && <form action={save}>
        <input type="hidden" name="operation" value="revoke" />
        <button className={button} disabled={busy}>Revocă accesul la portal</button>
      </form>}
    </div>}
    {message && <p className="text-sm" role="status">{message}</p>}
  </section>;
}
