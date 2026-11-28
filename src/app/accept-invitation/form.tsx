"use client";

import { PasswordField } from "../ui/password-field";

import { FormEvent, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

export default function AcceptInvitationForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/invitations/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      token: params.get("token") ?? "", name: form.get("name"), password: form.get("password"),
    }) });
    setBusy(false);
    if (!response.ok) { setMessage("Invitația nu este validă sau nu mai poate fi folosită."); return; }
    router.replace("/login?invitation=accepted");
  }
  return <form onSubmit={submit} className="p25-card grid gap-4">
    <h1 className="text-2xl font-semibold">Acceptă invitația</h1>
    <label className="grid gap-1 text-sm">Nume<input required maxLength={120} name="name" className="p25-field" /></label>
    <PasswordField label="Alege parola" required autoComplete="new-password" minLength={8} maxLength={128} name="password" />
    {message ? <p role="alert" className="p25-notice p25-notice-error text-sm">{message}</p> : null}
    <button disabled={busy} className="p25-button">{busy ? "Se procesează…" : "Creează contul"}</button>
  </form>;
}
