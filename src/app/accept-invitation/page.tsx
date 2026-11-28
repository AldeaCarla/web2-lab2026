import { AuthFrame } from "../ui/auth-frame";
import { Suspense } from "react";
import AcceptInvitationForm from "./form";

export default function AcceptInvitationPage() {
  return <AuthFrame><Suspense fallback={<p role="status">Se încarcă invitația…</p>}><AcceptInvitationForm /></Suspense></AuthFrame>;
}
