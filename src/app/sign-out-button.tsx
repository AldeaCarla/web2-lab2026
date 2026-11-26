"use client";

import { useRouter } from "next/navigation";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return <button className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { await authClient.signOut(); router.replace("/login"); router.refresh(); }}>Delogare</button>;
}
