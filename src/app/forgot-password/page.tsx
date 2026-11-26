"use client";

import { FormEvent, useState } from "react";
import { authClient } from "../../lib/auth-client";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await authClient.requestPasswordReset({ email: String(form.get("email")), redirectTo: `${location.origin}/reset-password` });
      setMessage("Dacă adresa aparține unui cont și serviciul de e-mail este configurat, vei primi un link temporar.");
    } catch {
      setMessage("Recuperarea parolei nu este disponibilă momentan. Serviciul de e-mail nu este configurat.");
    }
  }
  return <main className="mx-auto grid min-h-screen max-w-md content-center px-6"><form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-white p-7">
    <h1 className="text-2xl font-semibold">Recuperare parolă</h1>
    <label className="grid gap-1 text-sm">E-mail<input required type="email" name="email" className="rounded-lg border p-3" /></label>
    {message ? <p role="status" className="text-sm text-slate-700">{message}</p> : null}
    <button className="rounded-lg bg-blue-700 p-3 font-semibold text-white">Solicită link temporar</button>
  </form></main>;
}
