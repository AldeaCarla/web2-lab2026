import { AppShell } from "../../ui/shell";
import { getAuthorizedContext } from "../../../lib/authz";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "../change-password-form";

export default async function PasswordPage() {
  const context = await getAuthorizedContext("REAL") ?? await getAuthorizedContext("DEMO");
  if (!context) redirect("/login");
  return AppShell({ mode: context.environment, current: "/account/password", children: <main className="p25-page"><div className="max-w-md"><ChangePasswordForm /></div></main> });
}
