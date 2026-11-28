"use client";

import { PasswordField } from "../ui/password-field";

import { AuthFrame } from "../ui/auth-frame";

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
  return <form onSubmit={submit} className="p25-card grid gap-4">
    <h1 className="text-2xl font-semibold">Alege o parolă nouă</h1>
    <PasswordField label="Parolă" required autoComplete="new-password" minLength={8} maxLength={128} name="password" />
    <PasswordField label="Confirmă parola" required autoComplete="new-password" minLength={8} maxLength={128} name="confirm" />
    {message ? <p role="alert" className="p25-notice p25-notice-error text-sm">{message}</p> : null}
    <button className="p25-button">Schimbă parola</button>
  </form>;
}

export default function ResetPasswordPage() {
  return <AuthFrame><Suspense fallback={<p>Se încarcă…</p>}><ResetPasswordForm /></Suspense></AuthFrame>;
}
