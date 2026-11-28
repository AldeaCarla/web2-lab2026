"use client";

import { PasswordField } from "../ui/password-field";

import { AuthFrame } from "../ui/auth-frame";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "../../lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const result = await authClient.signIn.email({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    setBusy(false);
    if (result.error) {
      setError("E-mail sau parolă incorectă, ori cont dezactivat.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <AuthFrame>
      <form className="p25-card grid gap-4" onSubmit={submit}>
        <div><h1>Autentificare</h1><p className="p25-subtitle">Intră în contul tău P25.</p></div>
        <label className="grid gap-1 text-sm">E-mail<input required autoComplete="username" className="p25-field" name="email" type="email" /></label>
        <PasswordField label="Parolă" required autoComplete="current-password" name="password" />
        {error ? <p role="alert" className="p25-notice p25-notice-error text-sm">{error}</p> : null}
        <button disabled={busy} className="p25-button">{busy ? "Se verifică…" : "Autentificare"}</button>
        <a className="p25-link text-sm" href="/forgot-password">Ai uitat parola?</a>
        <p className="text-xs text-slate-600">Conturile sunt create numai prin invitație.</p>
      </form>
    </AuthFrame>
  );
}
