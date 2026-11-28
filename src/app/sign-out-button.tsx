"use client";

import { useRouter } from "next/navigation";
import { Icon } from "./ui/icons";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return <button className="p25-secondary" onClick={async () => { await authClient.signOut(); router.replace("/login"); router.refresh(); }}><Icon name="logout" size={16} /><span>Deconectare</span></button>;
}
