import { permits } from "../../lib/auth-policy";
import { allocationPayments } from "../../lib/reconciliation/allocation-history";
import { AppShell } from "../ui/shell";
import { notFound } from "next/navigation";
import type { AppEnvironment } from "../../lib/authz";
import { formatDemoPeriod, formatMinorAsRon } from "../../lib/demo-dashboard-data";
import { getAuthorizedContext } from "../../lib/authz";
import { prisma } from "../../lib/prisma";
import { maskIbans } from "../../lib/reconciliation/iban";
import { availableTranches } from "../../lib/reconciliation/allocation-history";
import { monthOf, reconciliationStatus } from "../../lib/reconciliation/matching";
import { allocationVersion, getReconciliationData } from "../../lib/reconciliation/store";
import { obligationBalance } from "../../lib/finances/calculations";
import { AllocationForm } from "./allocation-form";
import { ActionForm } from "./action-form";
import { reconcileDemo, reconcileReal } from "./actions";

export type ReconciliationParams = Promise<{ month?: string; status?: string; account?: string }>;

const statuses = {
  reconciled: "Reconciliată",
  unreconciled: "Nereconciliată",
  inapplicable: "Neaplicabilă",
} as const;

const fieldClass = "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";
const dayFormat = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeZone: "UTC" });

export async function ReconciliationScreen({ environment, searchParams }: {
  environment: AppEnvironment;
  searchParams: ReconciliationParams;
}) {
  const context = await getAuthorizedContext(environment);
  if (!context || !permits(context.roles, "read")) notFound();
  const operator = permits(context.roles, "operate");
  const admin = context.roles.includes("administrator");
  const now = new Date();

  const [{ month, status, account }, { rows, obligations, apartments, suggestions }, settings, rules] = await Promise.all([
    searchParams, getReconciliationData(environment),
    admin ? prisma.reconciliationSetting.findUnique({ where: { environment } }) : null,
    admin && environment === "DEMO" ? prisma.apartmentIbanRule.findMany({ where: { environment }, include: { apartment: true } }) : [],
  ]);
  const accounts = new Map(rows.map(({ statement }) => [statement.bankAccountId, statement.bankAccount.label]));
  const activeAccount = account && accounts.has(account) ? account : "";
  const months = [...new Set(rows.map((row) => monthOf(row.statement.periodStart)))].sort();
  const activeMonth = months.find((value) => value === month) ?? "";
  const activeStatus = Object.keys(statuses).find((value) => value === status) ?? "";
  const monthRows = rows.filter((row) => (!activeMonth || monthOf(row.statement.periodStart) === activeMonth) && (!activeAccount || row.statement.bankAccountId === activeAccount))
    .map((row) => ({ ...row, status: reconciliationStatus(row.amountMinor, row.identification) }));
  const visibleRows = monthRows.filter((row) => !activeStatus || row.status === activeStatus);
  const counts = { reconciled: 0, unreconciled: 0, inapplicable: 0 };
  let total = BigInt(0);
  for (const row of monthRows) {
    counts[row.status]++;
    if (row.status === "reconciled") total += row.amountMinor;
  }

  const openObligations = obligations.map((obligation) => ({
    ...obligation,
    remaining: obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, new Date())).remaining,
  })).filter((obligation) => obligation.remaining > BigInt(0));

  const action = environment === "DEMO" ? reconcileDemo : reconcileReal;
  return AppShell({ current: environment === "DEMO" ? "/reconciliere" : "/real/reconciliere", mode: environment, children: <main className="p25-page">
      <div>
        <p className="text-sm font-semibold text-amber-900">{environment === "DEMO" ? "DEMO · DATE FICTIVE" : "REAL"}</p>
        <h1>Reconciliere bancară</h1>
      </div>

      <section className="grid gap-4 p25-card">
        <form className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-semibold">Luna extrasului
            <select className={fieldClass} name="month" defaultValue={activeMonth}>
              <option value="">Toate lunile</option>
              {months.map((value) => <option key={value} value={value}>{formatDemoPeriod(new Date(`${value}-01`))}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Cont
            <select className={fieldClass} name="account" defaultValue={activeAccount}>
              <option value="">Toate conturile</option>
              {[...accounts].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Stare
            <select className={fieldClass} name="status" defaultValue={activeStatus}>
              <option value="">Toate stările</option>
              {Object.entries(statuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
          <button className="p25-button">Aplică filtrele</button>
        </form>
        {operator && (environment === "DEMO" ? (
          <ActionForm action={action} label="Reconciliază automat">
            <input type="hidden" name="operation" value="auto" />
            <input type="hidden" name="month" value={activeMonth} />
            <input type="hidden" name="account" value={activeAccount} />
          </ActionForm>
        ) : <p className="text-sm text-slate-700">În mediul REAL, asocierile se confirmă manual.</p>)}
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          {Object.entries(statuses).map(([value, text]) => (
            <div key={value}><dt>{text}</dt><dd className="font-semibold">{counts[value as keyof typeof counts]}</dd></div>
          ))}
          <div><dt>Total reconciliat</dt><dd className="font-semibold">{formatMinorAsRon(total)}</dd></div>
        </dl>
      </section>

      {admin && <details className="p25-card">
        <summary>Configurare reconciliere</summary>
        <ActionForm action={action} label="Salvează configurarea">
          <input type="hidden" name="operation" value="settings" />
          <label>Prag automat <input name="automatic" className={fieldClass} type="number" min="1" max="100" required defaultValue={settings?.automaticThreshold ?? 95} /></label>
          <label>Prag manual <input name="manual" className={fieldClass} type="number" min="0" max="99" required defaultValue={settings?.manualThreshold ?? 60} /></label>
          <label><input type="checkbox" name="newestFirst" defaultChecked={settings?.newestFirst} /> Obligațiile recente întâi</label>
        </ActionForm>
        {rules.length > 0 && <ul>{rules.map((rule) => <li key={rule.id}>
          {rule.masked} · {rule.apartment.label} · {rule.disabledAt ? "Dezactivată" : "Activă"}
          {!rule.disabledAt && <ActionForm action={action} label="Dezactivează regula">
            <input type="hidden" name="operation" value="disableIban" /><input type="hidden" name="ruleId" value={rule.id} />
          </ActionForm>}
        </li>)}</ul>}
      </details>}

      <div className="overflow-x-auto rounded-xl border border-sage bg-surface shadow-sm" tabIndex={0} role="region" aria-label="Tabel">
        <table className="w-full text-left text-sm">
          <thead className="bg-sage/55">
            <tr>{["Data", "Descriere", "Sumă", "Stare", "Asociere"].map((label) => <th scope="col" className="p-3" key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const available = openObligations.filter((item) => !row.identification || item.apartmentId === row.identification.apartmentId);
              const credit = row.amountMinor > BigInt(0);
              const remaining = credit ? availableTranches(row.amountMinor, row.bookedAt, row.reconciliations, row.returns, now)
                .reduce((sum, item) => sum + item.amountMinor, BigInt(0)) : BigInt(0);
              const eligible = !row.wrongTransferAt && credit && remaining > BigInt(0) && (row.identification || row.returns.length === 0);
              const allocations = row.reconciliations.filter((item) =>
                allocationPayments([item], now).reduce((sum, payment) => sum + payment.amountMinor, BigInt(0)) > BigInt(0));
              const suggestion = suggestions.get(row.id);
              const version = allocationVersion(row.reconciliations, row.returns);
              return (
                <tr className="border-t border-sage align-top" key={row.id}>
                  <td className="whitespace-nowrap p-3">{dayFormat.format(row.bookedAt)}</td>
                  <td className="p-3">{row.description ? maskIbans(row.description) : "—"}</td>
                  <td className="whitespace-nowrap p-3">{formatMinorAsRon(row.amountMinor)}</td>
                  <td className="p-3"><span className={`p25-status ${row.status === "reconciled" ? "p25-status-good" : row.status === "unreconciled" ? "p25-status-partial" : "bg-sage"}`}>{statuses[row.status]}</span></td>
                  <td className="p-3">
                    {!row.identification && suggestion && <div>
                      <p>{suggestion.status === "manual" ? "Verificare manuală" : suggestion.status === "automatic" ? "Eligibilă pentru potrivire automată" : "Neidentificată"} · {suggestion.score}/100</p>
                      <p className="text-muted">{[...suggestion.reasons, ...(suggestion.candidates[0]?.explanations ?? [])].join(" · ")}</p>
                    </div>}
                    {row.identification && <p>{row.identification.score === null ? "Confirmare manuală" : `Scor ${row.identification.score}/100`} · {row.identification.explanation}</p>}
                    {row.wrongTransferAt && <p>Transfer greșit</p>}
                    {!row.wrongTransferAt && row.identification && remaining > BigInt(0) && <p>Avans disponibil {formatMinorAsRon(remaining)}</p>}
                    {allocations.map((item) => <details key={item.id}>
                      <summary>{item.obligation.apartment.label} · {formatDemoPeriod(item.obligation.periodStart)}</summary>
                      {operator && <ActionForm action={action} label="Anulează alocarea">
                        <input type="hidden" name="operation" value="cancel" /><input type="hidden" name="id" value={item.id} />
                        <input className={fieldClass} name="amount" placeholder="Sumă parțială în lei (opțional)" aria-label="Sumă anulată" />
                        <input className={fieldClass} name="reason" placeholder="Justificare" aria-label="Justificare anulare" maxLength={200} required />
                      </ActionForm>}
                    </details>)}
                    {operator && eligible && !row.identification && <details>
                      <summary>Identifică fără alocare</summary>
                      <ActionForm action={action} label="Confirmă apartamentul">
                        <input type="hidden" name="operation" value="identify" />
                        <input type="hidden" name="transactionId" value={row.id} />
                        <select name="apartmentId" className={fieldClass} aria-label="Apartament" required defaultValue="">
                          <option value="" disabled>Alege apartamentul</option>
                          {apartments.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.code}</option>)}
                        </select>
                        <input className={fieldClass} name="reason" placeholder="Justificare" aria-label="Justificare identificare" maxLength={200} required />
                      </ActionForm>
                    </details>}
                    {operator && eligible && available.length > 0 && <AllocationForm key={version} action={action} transactionId={row.id}
                      version={version} advance={!!row.identification} fieldClass={fieldClass}
                      obligations={available.map((item) => ({
                        value: item.id + ":" + allocationVersion(item.reconciliations),
                        label: item.apartment.label + " · " + formatDemoPeriod(item.periodStart) + " · rămas " + formatMinorAsRon(item.remaining),
                      }))} />}
                    {admin && environment === "DEMO" && row.identification?.score === null && row.payerIban && <ActionForm action={action} label="Memorează regula IBAN">
                      <input type="hidden" name="operation" value="learnIban" /><input type="hidden" name="transactionId" value={row.id} />
                    </ActionForm>}
                    {row.returnDebit ? <p>Returnare asociată · efect din {dayFormat.format(row.returnDebit.effectiveAt)}</p>
                      : operator && !credit && row.amountMinor < BigInt(0) && <details>
                        <summary>{row.returnPending ? "Returnare neasociată" : "Gestionează returnarea"}</summary>
                        <ActionForm action={action} label="Asociază returnarea">
                          <input type="hidden" name="operation" value="return" /><input type="hidden" name="debitId" value={row.id} />
                          <select className={fieldClass} name="creditId" aria-label="Încasare returnată" required defaultValue="">
                            <option value="" disabled>Alege încasarea</option>
                            {rows.filter((entry) => entry.amountMinor > BigInt(0) && entry.bookedAt <= row.bookedAt).map((entry) =>
                              <option key={entry.id} value={entry.id}>{dayFormat.format(entry.bookedAt)} · {formatMinorAsRon(entry.amountMinor)}</option>)}
                          </select>
                          <input className={fieldClass} name="reason" placeholder="Justificare" aria-label="Justificare returnare" maxLength={200} required />
                          <label><input type="checkbox" name="wrongTransfer" /> Transfer greșit</label>
                        </ActionForm>
                        {!row.returnPending && <ActionForm action={action} label="Marchează ca neasociată">
                          <input type="hidden" name="operation" value="pendingReturn" /><input type="hidden" name="debitId" value={row.id} />
                          <input className={fieldClass} name="reason" placeholder="Justificare" aria-label="Justificare marcare" maxLength={200} required />
                        </ActionForm>}
                      </details>}
                  </td>
                </tr>
              );
            })}
            {!visibleRows.length && <tr><td colSpan={5} className="p-4 text-muted">Nicio tranzacție pentru filtrele selectate.</td></tr>}
          </tbody>
        </table>
      </div>
    </main> });
}
