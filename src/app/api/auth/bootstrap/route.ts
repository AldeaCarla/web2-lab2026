import { bootstrapFirstAdministrator } from "../../../../lib/account-management";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Cerere invalidă." }, { status: 400 }); }
  if (!body || typeof body !== "object") return Response.json({ error: "Cerere invalidă." }, { status: 400 });
  const input = body as Record<string, unknown>;
  if ([input.token, input.email, input.name, input.password].some((value) => typeof value !== "string")) return Response.json({ error: "Date incomplete." }, { status: 400 });
  try {
    await bootstrapFirstAdministrator(input as { token: string; email: string; name: string; password: string; environments: unknown });
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Configurarea inițială nu poate fi efectuată." }, { status: 403 });
  }
}
