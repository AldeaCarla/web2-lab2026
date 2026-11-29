import type { AuditScope, Prisma } from "../generated/prisma/client";

const actions = {
  "invitation.created": ["Invitație creată", ["invitationId", "roleCode"]],
  "invitation.accepted": ["Invitație acceptată", ["roleCode"]],
  "role.changed": ["Rol modificat", ["from", "to"]],
  "account.disabled": ["Cont dezactivat", []],
  "bootstrap.completed": ["Administrator inițial creat", []],
  "member.linked": ["Membru asociat", ["memberId", "apartmentId", "assignmentId", "validFrom", "closedAssignments"]],
  "member.unlinked": ["Acces membru revocat", ["memberId"]],
  "assignment.ended": ["Atribuire încheiată", ["memberId", "assignmentId", "validTo"]],
  "import.confirmed": ["Import confirmat", ["documentId", "kind", "period"]],
  "import.banking.confirmed": ["Extras bancar P25 importat", ["documentId", "bankAccountId", "format", "start", "end", "identified", "new", "duplicate", "uncertain", "confirmed", "segments", "manual"]],
  "reconciliation.automatic": ["Reconciliere automată", ["month", "count"]],
  "reconciliation.manual": ["Reconciliere manuală", ["reconciliationId", "transactionId", "obligationId", "amountMinor"]],
  "reconciliation.cancelled": ["Reconciliere anulată", ["reconciliationId", "transactionId", "obligationId", "releaseId", "amountMinor", "effectiveAt", "reason"]],
  "reconciliation.return": ["Returnare asociată", ["creditId", "debitId", "bookedAt", "effectiveAt", "amountMinor", "wrongTransfer", "reason"]],
  "reconciliation.return.pending": ["Debit de retur neasociat", ["debitId", "reason"]],
  "reconciliation.settings": ["Configurare reconciliere modificată", ["previous", "next"]],
  "reconciliation.iban": ["Regulă IBAN modificată", ["ruleId", "state"]],
  "reconciliation.advance": ["Avans alocat", ["reconciliationId", "transactionId", "obligationId", "amountMinor"]],
  "reconciliation.identified": ["Apartament confirmat pentru încasare", ["transactionId", "apartmentId", "reason"]],
  "penalty.policy.published": ["Politică de penalități publicată", ["policyId", "startsOn", "dailyBasisPoints", "capBasisPoints", "graceDays"]],
  "penalty.waived": ["Penalitate anulată", ["adjustmentId", "obligationId", "amountMinor", "grossMinor", "remainingMinor", "day"]],
  "penalty.corrected": ["Anulare de penalitate corectată", ["adjustmentId", "obligationId", "reversalId", "amountMinor", "grossMinor", "remainingMinor", "day"]],
  "penalty.rate.changed": ["Procent penalizare modificat", ["previous", "next"]],
  "penalty.dueDate.changed": ["Scadență modificată", ["obligationId", "previous", "next"]],
} as const;

type Action = keyof typeof actions;
export const auditActions = Object.entries(actions).map(([code, [label]]) => ({ code, label }));

export function writeAudit(
  db: Prisma.TransactionClient,
  actorId: string,
  scope: Exclude<AuditScope, "HISTORICAL">,
  action: Action,
  details: Prisma.InputJsonObject,
  targetId?: string,
) {
  const keys: readonly string[] = actions[action][1];
  const safeDetails = Object.fromEntries(Object.entries(details).filter(([key]) => keys.includes(key)));
  return db.authAuditEvent.create({ data: { actorId, scope, action, details: safeDetails, targetId } });
}

export function auditDetails(action: string, details: Prisma.JsonValue) {
  if (!Object.hasOwn(actions, action) || !details || typeof details !== "object" || Array.isArray(details)) return {};
  const keys: readonly string[] = actions[action as Action][1];
  return Object.fromEntries(Object.entries(details).filter(([key]) => keys.includes(key)));
}

export const auditScopeLabels: Record<AuditScope, string> = {
  DEMO: "DEMO", REAL: "REAL", GLOBAL: "Global", HISTORICAL: "Istoric",
};

export function auditScopes(demoAdministrator: boolean, realAdministrator: boolean): AuditScope[] {
  return [...(demoAdministrator ? ["DEMO" as const] : []), ...(realAdministrator ? ["REAL", "GLOBAL", "HISTORICAL"] as const : [])];
}
