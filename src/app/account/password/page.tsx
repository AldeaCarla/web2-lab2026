import { AppShell } from "../../ui/shell";
import { requireEnvironmentAccess } from "../../../lib/authz";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "../change-password-form";

export default async function PasswordPage() {
  const context = await requireEnvironmentAccess("REAL");
  if (!context) redirect("/login");
  return AppShell({ mode: "REAL", current: "/account/password", children: <main className="p25-page"><div className="max-w-md"><ChangePasswordForm /></div></main> });
}
