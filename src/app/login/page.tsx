"use client";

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
    <main className="mx-auto grid min-h-screen max-w-md content-center px-6">
      <form className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm" onSubmit={submit}>
        <h1 className="text-2xl font-semibold">Autentificare P25</h1>
        <label className="grid gap-1 text-sm">E-mail<input required autoComplete="username" className="rounded-lg border p-3" name="email" type="email" /></label>
        <label className="grid gap-1 text-sm">Parolă<input required autoComplete="current-password" className="rounded-lg border p-3" name="password" type="password" /></label>
        {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        <button disabled={busy} className="rounded-lg bg-blue-700 p-3 font-semibold text-white">{busy ? "Se verifică…" : "Autentificare"}</button>
        <a className="text-sm text-blue-700 underline" href="/forgot-password">Ai uitat parola?</a>
        <p className="text-xs text-slate-600">Conturile sunt create numai prin invitație.</p>
      </form>
    </main>
  );
}
