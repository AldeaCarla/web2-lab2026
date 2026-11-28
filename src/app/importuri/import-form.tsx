"use client";

import { useRef, useState } from "react";

type Preview = {
  token: string;
  title: string;
  period: string;
  balances: string | null;
  headers: string[];
  rows: string[][];
  counts?: { identified: number; new: number; duplicate: number; uncertain: number };
  confirmed?: boolean;
  errors?: string[];
  warnings?: string[];
  review?: { position: number; allowNew: boolean; candidates: { id: string; reference: string | null; matchedFingerprint: boolean }[] }[];
};

const button = "p25-button";

export function ImportForm({ bankFormatsEnabled = false }: { bankFormatsEnabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState("legacy");
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const review = new Map(preview?.review?.map(entry => [String(entry.position), entry]));
  const needsReview = preview?.review?.some(entry => !decisions[entry.position]);

  async function send(phase: "preview" | "confirm") {
    const file = input.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setStatus("");
    const body = new FormData();
    body.set("file", file);
    body.set("phase", phase);
    body.set("format", format);
    if (phase === "confirm" && preview) {
      body.set("token", preview.token);
      body.set("decisions", JSON.stringify(decisions));
    } else {
      setPreview(null);
      setDecisions({});
    }
    try {
      const response = await fetch("/api/imports", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) { setPreview(null); setDecisions({}); }
        throw new Error(result.error ?? "Cererea de import a eșuat.");
      }
      if (phase === "preview") {
        setPreview(result);
        if (!result.errors?.length) setStatus("Verifică previzualizarea și eventualele decizii necesare.");
      } else {
        if (input.current) input.current.value = "";
        setPreview(null);
        setDecisions({});
        setStatus(result.confirmed === false ? "Document importat. Sold neconfirmat." : "Document importat.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Cererea de import a eșuat.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4 p25-card"
      onSubmit={(event) => { event.preventDefault(); void send("preview"); }}>
      <label className="grid gap-2 text-sm font-semibold">Format document
        <select value={format} disabled={busy} onChange={event => {
          setFormat(event.target.value); setPreview(null); setDecisions({}); setStatus(""); setError("");
          if (input.current) input.current.value = "";
        }}>
          <option value="legacy">Document didactic existent (Excel sau PDF)</option>
          <option value="maintenance">Listă de întreținere XLSX</option>
          <option value="pdf">Extras didactic sau justificativ PDF</option>
          {bankFormatsEnabled && <>
            <option value="csv">P25 CSV – sumă cu semn</option>
            <option value="xlsx">P25 XLSX – debit și credit</option>
          </>}
        </select>
      </label>
      <label className="grid gap-2 text-sm font-semibold">
        Fișier
        <input ref={input} type="file" required accept={format === "legacy" ? ".xlsx,.pdf" : format === "maintenance" ? ".xlsx" : "." + format} disabled={busy}
          className="rounded-lg border border-slate-300 p-2 font-normal"
          onChange={() => { setPreview(null); setDecisions({}); setError(""); setStatus(""); }} />
      </label>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={button} disabled={busy}>Previzualizează și validează</button>
        {preview && <button type="button" className={button} disabled={busy || Boolean(needsReview) || Boolean(preview.errors?.length)} onClick={() => void send("confirm")}>Confirmă importul</button>}
      </div>
      {busy && <p role="status" className="text-sm">Se prelucrează documentul…</p>}
      {status && <p role="status" className="text-sm text-green-800">{status}</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {preview && (
        <section aria-label="Previzualizare" className="grid gap-2">
          <h2 className="text-lg font-semibold">{preview.title}</h2>
          <p className="text-sm text-slate-700">{preview.period}</p>
          {preview.balances && <p className="text-sm text-slate-700">{preview.balances}</p>}
          {preview.counts && <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {([["Identificate", "identified"], ["Noi", "new"], ["Duplicate confirmate", "duplicate"], ["Duplicate incerte", "uncertain"]] as const)
              .map(([label,key]) => <div key={key} className="rounded-lg bg-sage/60 p-3"><dt>{label}</dt><dd className="text-lg font-semibold">{preview.counts?.[key]}</dd></div>)}
          </dl>}
          {preview.errors?.map(message => <p role="alert" key={message}>{message}</p>)}
          {preview.warnings?.map(message => <p key={message} className="p25-notice p25-notice-warning">{message}</p>)}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="bg-slate-100">{preview.headers.map((header) => <th scope="col" className="p-2" key={header}>{header}</th>)}</tr></thead>
              <tbody>{preview.rows.map((row, index) => (
                <tr className="border-b border-slate-200" key={index}>
                  {row.map((value, column) => <td className="p-2" key={column}>{value}</td>)}
                  {preview.counts && <td className="p-2">{review.has(row[0]) ? (
                    <select aria-label={`Decizie pentru rândul ${row[0]}`} value={decisions[row[0]] ?? ""} disabled={busy}
                      onChange={event => {
                        const value = event.target.value;
                        setDecisions(current => {
                          const next = { ...current };
                          if (value) next[row[0]] = value;
                          else delete next[row[0]];
                          return next;
                        });
                      }}>
                      <option value="">Alege o decizie</option>
                      {review.get(row[0])?.allowNew && <option value="new">Tranzacție distinctă</option>}
                      {review.get(row[0])?.candidates.map(candidate => <option key={candidate.id} value={candidate.id}>
                        Aceeași tranzacție · {candidate.reference ?? "fără referință"} · {candidate.id.slice(0,8)}{candidate.matchedFingerprint ? " · amprentă identică" : ""}
                      </option>)}
                    </select>) : "—"}</td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
    </form>
  );
}
