import { acceptInvitation } from "../../../../lib/account-management";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Cerere invalidă." }, { status: 400 }); }
  if (!body || typeof body !== "object") return Response.json({ error: "Cerere invalidă." }, { status: 400 });
  const input = body as Record<string, unknown>;
  if (typeof input.token !== "string" || typeof input.name !== "string" || typeof input.password !== "string") {
    return Response.json({ error: "Date incomplete." }, { status: 400 });
  }
  try {
    await acceptInvitation(input.token, input.name, input.password);
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Invitația nu poate fi acceptată." }, { status: 400 });
  }
}
