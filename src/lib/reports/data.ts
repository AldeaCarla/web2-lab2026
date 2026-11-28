import { bankImportsEnabled } from "../imports/bank/activation";
import type { AppEnvironment } from "../authz";
import { formatDemoPeriod, formatMinorAsRon } from "../demo-dashboard-data";
import { stage5BankLabel } from "../imports/scope.mjs";
import { prisma } from "../prisma";
import { reconciliationStatus } from "../reconciliation/matching";
import { statementMonth } from "../reconciliation/store";
import { bankSummary, reportExpenses, reportMonth, reportObligation, reportTitles, type ReportSelection } from "./model";

export type ReportTable = {
  title: string;
  columns: string[];
  rows: string[][];
};

export type ReportDocument = {
  environment: AppEnvironment;
  association: string;
  title: string;
  period: string;
  generatedAt: string;
  notes: string[];
  tables: ReportTable[];
};

const zero = BigInt(0);
const dateLabel = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeZone: "UTC" });
const money = (amount: bigint | null) => amount === null ? "Indisponibil" : formatMinorAsRon(amount);

export function monthLabel(month: string) {
  return month === "toate" ? "Toate lunile" : formatDemoPeriod(new Date(month + "-01T00:00:00Z"));
}

export function reportAssociation(environment: AppEnvironment) {
  return environment === "DEMO" ? "Asociația Bloc A" : process.env.P25_REAL_ASSOCIATION_NAME?.trim() || null;
}

export async function loadReport(environment: AppEnvironment, selection: ReportSelection, association: string, asOf = new Date()) {
  const maintenance = selection.kind === "intretinere";
  const range = statementMonth(selection.month);
  const bankFilter = environment === "DEMO" ? {
    bankAccount: bankImportsEnabled()
      ? { OR: [{ label: stage5BankLabel }, { importAccountCode: { not: null } }] }
      : { label: stage5BankLabel },
  } : {};
  const notes: string[] = [];
  const tables: ReportTable[] = [];

  const months = await prisma.$transaction(async (db) => {
    const periods = maintenance
      ? await db.obligation.findMany({ where: { environment }, distinct: ["periodStart"], select: { periodStart: true } })
      : await db.statement.findMany({ where: { environment, ...bankFilter }, distinct: ["periodStart"], select: { periodStart: true } });
    const months = [...new Set(periods.map(({ periodStart }) => reportMonth(periodStart)))].sort();
    if (selection.month !== "toate" && !months.includes(selection.month)) return months;

    if (maintenance) {
      const obligations = await db.obligation.findMany({
        where: { environment, periodStart: range },
        include: {
          apartment: { select: { label: true } },
          reconciliations: { include: { transaction: { select: { amountMinor: true, bookedAt: true } } } },
        },
        orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }, { id: "asc" }],
      });
      const setting = environment === "DEMO" ? await db.penaltySetting.findUnique({ where: { environment } }) : null;
      let owed = zero, paid = zero, remaining = zero, penalty = zero, missing = 0, paidCount = 0;
      const rows = obligations.map((obligation) => {
        const balance = reportObligation(obligation.amountMinor, obligation.dueAt, setting?.dailyBasisPoints ?? null,
          obligation.reconciliations.map(({ transaction }) => transaction), asOf);
        owed += obligation.amountMinor;
        paid += balance.paid;
        remaining += balance.remaining;
        if (balance.remaining === zero) paidCount++;
        if (balance.penalty === null) missing++;
        else penalty += balance.penalty;
        return [formatDemoPeriod(obligation.periodStart), obligation.apartment.label, money(obligation.amountMinor),
          money(balance.paid), money(balance.remaining), balance.penalty === null ? "Necalculată" : money(balance.penalty)];
      });
      if (rows.length) {
        notes.push(`Situația obligațiilor și a penalităților la data de ${dateLabel.format(asOf)} (UTC).`);
        notes.push(`${new Set(obligations.map(({ apartmentId }) => apartmentId)).size} apartamente · ${obligations.length} obligații · ${paidCount} achitate integral`);
        const penaltyTotal = missing === rows.length ? "Necalculată"
          : missing ? `Total estimat parțial: ${money(penalty)} (${missing} necalculate)` : money(penalty);
        rows.push(["Total", "", money(owed), money(paid), money(remaining), penaltyTotal]);
        tables.push({ title: "Obligații", columns: ["Luna", "Apartament", "Datorat", "Achitat", "Rămas", "Penalitate estimată"], rows });
      }
      return months;
    }

    const statements = await db.statement.findMany({
      where: { environment, ...bankFilter, periodStart: range },
      include: {
        bankAccount: { select: { label: true } },
        transactions: {
          include: { reconciliation: { include: { obligation: { include: { apartment: { select: { label: true } } } } } } },
          orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ bankAccount: { label: "asc" } }, { periodStart: "asc" }, { id: "asc" }],
    });
    const accounts = new Map<string, typeof statements>();
    for (const statement of statements) {
      const account = accounts.get(statement.bankAccountId) ?? [];
      account.push(statement);
      accounts.set(statement.bankAccountId, account);
    }
    for (const account of accounts.values()) {
      const title = account[0].bankAccount.label;
      const summary = bankSummary(account);
      const transactions = account.flatMap((statement) => statement.transactions);
      const credits = transactions.filter(({ amountMinor }) => amountMinor > zero).length;
      const debits = transactions.filter(({ amountMinor }) => amountMinor < zero).length;
      const unreconciled = transactions.filter((row) => reconciliationStatus(row.amountMinor, row.reconciliation) === "unreconciled").length;
      const status = summary.confirmed ? "Sold confirmat" : `Sold neconfirmat · ${summary.issues.join(" · ")}`;
      const rows = [
        ["Sold inițial", money(summary.opening)],
        ["Încasări", money(summary.credits)],
        ["Ieșiri", money(summary.debits)],
        ["Sold final din extras", money(summary.closing)],
        ["Diferență de reconciliere", money(summary.difference)],
        ["Starea soldului", status],
        ["Tranzacții", `${transactions.length} · ${credits} încasări · ${debits} ieșiri`],
      ];
      if (account.some(statement => statement.bankImportId !== null)) {
        const source = (value: string | null) => value === "DECLARED" ? "Declarat" : value === "DERIVED" ? "Derivat exact" : "Indisponibil";
        rows.push(["Proveniența soldului inițial", source(account[0].openingBalanceSource)]);
        rows.push(["Proveniența soldului final", source(account.at(-1)!.closingBalanceSource)]);
      }
      if (selection.kind === "reconciliere") rows.push(["Încasări nereconciliate", String(unreconciled)]);
      tables.push({ title, columns: ["Sumar bancar", "Valoare"], rows });

      if (selection.kind === "financiar") {
        const expenses = reportExpenses(environment, transactions).map(([category, amount]) => [category, money(amount)]);
        expenses.push(["Total ieșiri", money(summary.debits)]);
        tables.push({ title: `Ieșiri pe categorii · ${title}`, columns: ["Categorie", "Valoare"], rows: expenses });
      } else {
        tables.push({
          title: `Tranzacții · ${title}`,
          columns: ["Data", "Descriere", "Sumă", "Stare", "Obligație asociată"],
          rows: transactions.map((transaction) => {
            const link = transaction.reconciliation;
            const status = reconciliationStatus(transaction.amountMinor, link);
            return [dateLabel.format(transaction.bookedAt), transaction.description ?? "—", money(transaction.amountMinor),
              { reconciled: "Reconciliată", unreconciled: "Nereconciliată", inapplicable: "Neaplicabilă" }[status],
              link ? `${link.obligation.apartment.label} · ${formatDemoPeriod(link.obligation.periodStart)}` : "—"];
          }),
        });
      }
    }
    return months;
  }, { isolationLevel: "RepeatableRead" });

  const invalidMonth = selection.month !== "toate" && !months.includes(selection.month);
  if (!tables.length && !invalidMonth) notes.push("Nu există date pentru raportul selectat.");
  const firstMonth = months[0];
  const lastMonth = months.at(-1);
  const period = selection.month === "toate" && firstMonth && lastMonth
    ? `Toate lunile · ${monthLabel(firstMonth)}${firstMonth === lastMonth ? "" : ` – ${monthLabel(lastMonth)}`}`
    : monthLabel(selection.month);
  const document: ReportDocument = {
    environment, association, title: reportTitles[selection.kind], period,
    generatedAt: `${dateLabel.format(asOf)} (UTC)`, notes, tables,
  };
  return { document, months, invalidMonth };
}
