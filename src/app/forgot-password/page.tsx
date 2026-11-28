"use client";

import { AuthFrame } from "../ui/auth-frame";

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
  return <AuthFrame><form onSubmit={submit} className="p25-card grid gap-4">
    <h1 className="text-2xl font-semibold">Recuperare parolă</h1>
    <label className="grid gap-1 text-sm">E-mail<input required type="email" name="email" className="p25-field" /></label>
    {message ? <p role="status" className="p25-notice text-sm">{message}</p> : null}
    <button className="p25-button">Solicită link temporar</button>
  </form></AuthFrame>;
}
