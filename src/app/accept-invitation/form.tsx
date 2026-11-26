"use client";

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
  return <main className="mx-auto grid min-h-screen max-w-md content-center px-6"><form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-white p-7">
    <h1 className="text-2xl font-semibold">Acceptă invitația</h1>
    <label className="grid gap-1 text-sm">Nume<input required maxLength={120} name="name" className="rounded-lg border p-3" /></label>
    <label className="grid gap-1 text-sm">Alege parola<input required minLength={8} maxLength={128} type="password" name="password" className="rounded-lg border p-3" /></label>
    {message ? <p role="alert" className="text-sm text-red-700">{message}</p> : null}
    <button disabled={busy} className="rounded-lg bg-blue-700 p-3 font-semibold text-white">{busy ? "Se procesează…" : "Creează contul"}</button>
  </form></main>;
}
