"use client";

import { PasswordField } from "../ui/password-field";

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
  return <form onSubmit={submit} className="p25-card grid gap-4">
    <h1 className="text-2xl font-semibold">Schimbă parola</h1>
    <PasswordField label="Parola actuală" required autoComplete="current-password" name="currentPassword" />
    <PasswordField label="Parola nouă" required autoComplete="new-password" minLength={8} maxLength={128} name="newPassword" />
    <PasswordField label="Confirmă parola nouă" required autoComplete="new-password" minLength={8} maxLength={128} name="confirm" />
    {message ? <p role="status" className="p25-notice text-sm">{message}</p> : null}
    <button className="p25-button">Actualizează parola</button>
  </form>;
}
