"use client";

import { FormEvent, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { authClient } from "../../lib/auth-client";
import { Suspense } from "react";

function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== String(form.get("confirm"))) { setMessage("Parolele nu coincid."); return; }
    const result = await authClient.resetPassword({ newPassword: password, token: params.get("token") ?? "" });
    if (result.error) { setMessage("Linkul este invalid sau expirat."); return; }
    router.replace("/login?password=reset");
  }
  return <form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-white p-7">
    <h1 className="text-2xl font-semibold">Alege o parolă nouă</h1>
    <label className="grid gap-1 text-sm">Parolă<input required minLength={8} maxLength={128} type="password" name="password" className="rounded-lg border p-3" /></label>
    <label className="grid gap-1 text-sm">Confirmă parola<input required minLength={8} maxLength={128} type="password" name="confirm" className="rounded-lg border p-3" /></label>
    {message ? <p role="alert" className="text-sm text-red-700">{message}</p> : null}
    <button className="rounded-lg bg-blue-700 p-3 font-semibold text-white">Schimbă parola</button>
  </form>;
}

export default function ResetPasswordPage() {
  return <main className="mx-auto grid min-h-screen max-w-md content-center px-6"><Suspense fallback={<p>Se încarcă…</p>}><ResetPasswordForm /></Suspense></main>;
}
