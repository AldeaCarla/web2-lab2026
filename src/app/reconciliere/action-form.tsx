"use client";

import { useActionState, type ReactNode } from "react";

type Result = { message: string; error?: boolean };
export type ReconciliationAction = (previous: Result, form: FormData) => Promise<Result>;

export function ActionForm({ action, label, children, disabled = false }: { action: ReconciliationAction; label: string; children: ReactNode; disabled?: boolean }) {
  const [result, submit, pending] = useActionState(action, { message: "" });
  return (
    <form action={submit} className="grid gap-2">
      {children}
      <button disabled={pending || disabled} className="w-fit p25-secondary">
        {pending ? "Se procesează…" : label}
      </button>
      {result.message && <p role={result.error ? "alert" : "status"} className={result.error ? "text-sm text-red-800" : "text-sm text-green-800"}>{result.message}</p>}
    </form>
  );
}
