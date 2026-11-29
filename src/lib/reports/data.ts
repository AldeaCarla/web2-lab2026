import { obligationBalance } from "../finances/calculations";
import { loadPenaltySettings, obligationPenalty, penaltyRelations } from "../finances/penalty-data";
import { civilDay, sumPenalties, type PenaltyAmounts } from "../finances/penalties";
import { maskIbans } from "../reconciliation/iban";
import { allocationPayments } from "../reconciliation/allocation-history";
import { bankImportsEnabled } from "../imports/bank/activation";
import type { AppEnvironment } from "../authz";
import { formatDemoPeriod, formatMinorAsRon } from "../demo-dashboard-data";
import { stage5BankLabel } from "../imports/scope.mjs";
import { prisma } from "../prisma";
import { reconciliationStatus } from "../reconciliation/matching";
import { statementMonth } from "../reconciliation/store";
import { bankSummary, reportExpenses, reportMonth, reportTitles, type ReportSelection } from "./model";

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
    const obligationPeriods = selection.kind === "financiar"
      ? await db.obligation.findMany({ where: { environment }, distinct: ["periodStart"], select: { periodStart: true } })
      : [];
    const months = [...new Set([...periods, ...obligationPeriods].map(({ periodStart }) => reportMonth(periodStart)))].sort();
    if (selection.month !== "toate" && !months.includes(selection.month)) return months;

    let receivables: ReportTable | undefined;
    if (maintenance || selection.kind === "financiar") {
      const obligations = await db.obligation.findMany({
        where: { environment, periodStart: range },
        include: { ...penaltyRelations, apartment: { select: { label: true } } },
        orderBy: [{ periodStart: "asc" }, { apartment: { label: "asc" } }, { id: "asc" }],
      });
      const settings = await loadPenaltySettings(db, environment);
      const balances = obligations.map(obligation => ({
        ...obligationBalance(obligation.amountMinor, allocationPayments(obligation.reconciliations, asOf)),
        penalty: obligationPenalty(obligation, settings, asOf),
        obligation,
      }));
      const total = balances.reduce((sum, row) => ({
        owed: sum.owed + row.obligation.amountMinor, paid: sum.paid + row.paid, remaining: sum.remaining + row.remaining,
      }), { owed: zero, paid: zero, remaining: zero });
      const penalties = sumPenalties(balances);
      const amounts = ({ gross, waived, remaining }: PenaltyAmounts) =>
        [gross, waived, remaining].map(amount => amount === null ? "Necalculată" : money(amount));
      const columns = ["Principal datorat", "Principal achitat", "Principal rămas", "Penalitate calculată", "Penalitate anulată", "Penalitate rămasă"];
      notes.push(`Situația creanțelor la ${civilDay(asOf)} · Europe/Bucharest.`);
      if (penalties.missing) notes.push(`${penalties.missing} obligații cu penalități necalculate.`);
      if (balances.length) {
        const legacy = balances.some(row => row.penalty.historical !== null);
        if (legacy) columns.push("Estimare istorică");
        const totals = [money(total.owed), money(total.paid), money(total.remaining), ...amounts(penalties)];
        if (legacy) totals.push(money(balances.reduce((sum, row) => sum + (row.penalty.historical ?? zero), zero)));
        if (maintenance) {
          const rows = balances.map(row => [
            formatDemoPeriod(row.obligation.periodStart), row.obligation.apartment.label,
            money(row.obligation.amountMinor), money(row.paid), money(row.remaining), ...amounts(row.penalty),
            ...(legacy ? [row.penalty.historical === null ? "—" : money(row.penalty.historical)] : []),
          ]);
          rows.push(["Total", "", ...totals]);
          tables.push({ title: "Obligații", columns: ["Luna", "Apartament", ...columns], rows });
        } else {
          receivables = { title: "Creanțe din obligații", columns: ["Indicator", "Valoare"],
            rows: columns.map((column, index) => [column, totals[index]]) };
        }
      }
      if (maintenance) return months;
    }

    const statements = await db.statement.findMany({
      where: { environment, ...bankFilter, periodStart: range },
      include: {
        bankAccount: { select: { label: true } },
        transactions: {
          include: { returnDebit: true, identification: true, reconciliations: { include: { releases: true, obligation: { include: { apartment: { select: { label: true } } } } } } },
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
      const unreconciled = transactions.filter((row) => reconciliationStatus(row.amountMinor, row.identification) === "unreconciled").length;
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
        const expenses = reportExpenses(environment, transactions.filter((row) => !row.returnDebit && !row.returnPending)).map(([category, amount]) => [category, money(amount)]);
        const returned = transactions.filter((row) => row.returnDebit).reduce((sum, row) => sum - row.amountMinor, zero);
        const pending = transactions.filter((row) => row.returnPending && !row.returnDebit).reduce((sum, row) => sum - row.amountMinor, zero);
        if (returned) expenses.push(["Returnări asociate", money(returned)]);
        if (pending) expenses.push(["Returnări neasociate", money(pending)]);
        expenses.push(["Total ieșiri", money(summary.debits)]);
        tables.push({ title: `Ieșiri pe categorii · ${title}`, columns: ["Categorie", "Valoare"], rows: expenses });
      } else {
        tables.push({
          title: `Tranzacții · ${title}`,
          columns: ["Data", "Descriere", "Sumă", "Stare", "Obligație asociată"],
          rows: transactions.map((transaction) => {
            const links = transaction.reconciliations.filter((allocation) => allocationPayments([allocation], asOf).reduce((sum, payment) => sum + payment.amountMinor, zero) > zero);
            const status = reconciliationStatus(transaction.amountMinor, transaction.identification);
            return [dateLabel.format(transaction.bookedAt), transaction.description ? maskIbans(transaction.description) : "—", money(transaction.amountMinor),
              transaction.returnDebit ? "Returnare asociată" : transaction.wrongTransferAt ? "Transfer greșit" : transaction.returnPending ? "Returnare neasociată" : { reconciled: "Reconciliată", unreconciled: "Nereconciliată", inapplicable: "Neaplicabilă" }[status],
              links.map(({ obligation }) => `${obligation.apartment.label} · ${formatDemoPeriod(obligation.periodStart)}`).join(", ") || "—"];
          }),
        });
      }
    }
    if (receivables) tables.push(receivables);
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
