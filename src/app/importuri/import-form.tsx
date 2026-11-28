"use client";

import { useRef, useState } from "react";

type Preview = {
  token: string;
  title: string;
  period: string;
  balances: string | null;
  headers: string[];
  rows: string[][];
};

const button = "rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";

export function ImportForm() {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(phase: "preview" | "confirm") {
    const file = input.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setStatus("");
    const body = new FormData();
    body.set("file", file);
    body.set("phase", phase);
    if (phase === "confirm" && preview) body.set("token", preview.token);
    setPreview(null);
    try {
      const response = await fetch("/api/imports", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Cererea de import a eșuat.");
      if (phase === "preview") {
        setPreview(result);
        setStatus("Document valid. Verifică previzualizarea și confirmă importul.");
      } else {
        if (input.current) input.current.value = "";
        setStatus("Document importat.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Cererea de import a eșuat.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5"
      onSubmit={(event) => { event.preventDefault(); void send("preview"); }}>
      <label className="grid gap-2 text-sm font-semibold">
        Document Excel sau PDF
        <input ref={input} type="file" required accept=".xlsx,.pdf" disabled={busy}
          className="rounded-lg border border-slate-300 p-2 font-normal"
          onChange={() => { setPreview(null); setError(""); setStatus(""); }} />
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={button} disabled={busy}>Previzualizează și validează</button>
        {preview && <button type="button" className={button} disabled={busy} onClick={() => void send("confirm")}>Confirmă importul</button>}
      </div>
      {busy && <p role="status" className="text-sm">Se prelucrează documentul…</p>}
      {status && <p role="status" className="text-sm text-green-800">{status}</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {preview && (
        <section aria-label="Previzualizare" className="grid gap-2">
          <h2 className="text-lg font-semibold">{preview.title}</h2>
          <p className="text-sm text-slate-700">{preview.period}</p>
          {preview.balances && <p className="text-sm text-slate-700">{preview.balances}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="bg-slate-100">{preview.headers.map((header) => <th scope="col" className="p-2" key={header}>{header}</th>)}</tr></thead>
              <tbody>{preview.rows.map((row, index) => (
                <tr className="border-b border-slate-200" key={index}>
                  {row.map((value, column) => <td className="p-2" key={column}>{value}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
    </form>
  );
}
