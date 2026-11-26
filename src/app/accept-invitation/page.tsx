import { Suspense } from "react";
import AcceptInvitationForm from "./form";

export default function AcceptInvitationPage() {
  return <Suspense fallback={<main className="mx-auto grid min-h-screen max-w-md content-center px-6">Se încarcă invitația…</main>}><AcceptInvitationForm /></Suspense>;
}
