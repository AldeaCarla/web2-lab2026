"use client";

import { useState } from "react";
import { ActionForm, type ReconciliationAction } from "./action-form";

export function AllocationForm({ action, transactionId, version, obligations, advance, fieldClass }: {
  action: ReconciliationAction;
  transactionId: string;
  version: string;
  obligations: { label: string; value: string }[];
  advance: boolean;
  fieldClass: string;
}) {
  const [obligation, select] = useState("");
  const [amount, setAmount] = useState("");
  const [later, setLater] = useState(false);
  const [preview, setPreview] = useState(false);
  const selected = obligations.find(({ value }) => value === obligation);
  const valid = selected && /^\d{1,14}(?:[.,]\d{1,2})?$/.test(amount.trim()) && Number(amount.replace(",", ".")) > 0;
  return (
    <ActionForm action={action} label="Confirmă alocarea" disabled={!preview || !valid}>
      <input type="hidden" name="operation" value="associate" />
      <input type="hidden" name="transactionId" value={transactionId} />
      <input type="hidden" name="version" value={version} />
      <select name="obligationId" className={fieldClass} aria-label="Obligație" required value={obligation} onChange={(event) => { select(event.target.value); setPreview(false); }}>
        <option value="" disabled>Alege obligația</option>
        {obligations.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <input className={fieldClass} name="amount" placeholder="Sumă în lei" aria-label="Sumă alocată" required value={amount} onChange={(event) => { setAmount(event.target.value); setPreview(false); }} />
      <input className={fieldClass} name="reason" placeholder="Justificare" aria-label="Justificare alocare" maxLength={200} required />
      {advance && <label><input name="advance" type="checkbox" checked={later} onChange={(event) => { setLater(event.target.checked); setPreview(false); }} /> Aplică și sumele eliberate la data curentă</label>}
      <button type="button" className="w-fit p25-secondary" disabled={!valid} onClick={() => setPreview(true)}>Previzualizează alocarea</button>
      {preview && selected && <p role="status">{amount} lei pentru {selected.label}{later ? " · aplicare la data curentă" : ""}</p>}
    </ActionForm>
  );
}
