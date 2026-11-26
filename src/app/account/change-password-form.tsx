"use client";

import { FormEvent, useState } from "react";
import { authClient } from "../../lib/auth-client";

export function ChangePasswordForm() {
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword"));
    if (newPassword !== String(form.get("confirm"))) { setMessage("Parolele noi nu coincid."); return; }
    const result = await authClient.changePassword({ currentPassword: String(form.get("currentPassword")), newPassword, revokeOtherSessions: true });
    setMessage(result.error ? "Parola actuală este incorectă sau parola nouă nu este validă." : "Parola a fost schimbată; celelalte sesiuni au fost revocate.");
  }
  return <form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-white p-7">
    <h1 className="text-2xl font-semibold">Schimbă parola</h1>
    <label className="grid gap-1 text-sm">Parola actuală<input required type="password" name="currentPassword" className="rounded-lg border p-3" /></label>
    <label className="grid gap-1 text-sm">Parola nouă<input required minLength={8} maxLength={128} type="password" name="newPassword" className="rounded-lg border p-3" /></label>
    <label className="grid gap-1 text-sm">Confirmă parola nouă<input required minLength={8} maxLength={128} type="password" name="confirm" className="rounded-lg border p-3" /></label>
    {message ? <p role="status" className="text-sm text-slate-700">{message}</p> : null}
    <button className="rounded-lg bg-blue-700 p-3 font-semibold text-white">Actualizează parola</button>
  </form>;
}
