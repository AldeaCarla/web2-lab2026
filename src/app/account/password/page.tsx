import { requireEnvironmentAccess } from "../../../lib/authz";
import { redirect } from "next/navigation";
import { ChangePasswordForm } from "../change-password-form";

export default async function PasswordPage() {
  const context = await requireEnvironmentAccess("REAL");
  if (!context) redirect("/login");
  return <main className="mx-auto grid min-h-screen max-w-md content-center px-6"><ChangePasswordForm /></main>;
}
