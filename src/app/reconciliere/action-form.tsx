"use client";

import { useActionState, type ReactNode } from "react";

type Result = { message: string; error?: boolean };
export type ReconciliationAction = (previous: Result, form: FormData) => Promise<Result>;

export function ActionForm({ action, label, children }: { action: ReconciliationAction; label: string; children: ReactNode }) {
  const [result, submit, pending] = useActionState(action, { message: "" });
  return (
    <form action={submit} className="grid gap-2">
      {children}
      <button disabled={pending} className="w-fit rounded-lg border border-blue-700 px-3 py-1.5 text-sm font-semibold text-blue-800 disabled:opacity-50">
        {pending ? "Se procesează…" : label}
      </button>
      {result.message && <p role={result.error ? "alert" : "status"} className={result.error ? "text-sm text-red-800" : "text-sm text-green-800"}>{result.message}</p>}
    </form>
  );
}
