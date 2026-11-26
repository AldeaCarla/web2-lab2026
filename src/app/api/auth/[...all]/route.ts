import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "../../../../lib/auth";

const handler = toNextJsHandler(auth);
const rejectPublicSignup = (request: Request) => {
  const pathname = new URL(request.url).pathname;
  if (request.method === "POST" && pathname.endsWith("/sign-up/email")) {
    return Response.json({ message: "Înregistrarea este disponibilă numai prin invitație." }, { status: 403 });
  }
  return null;
};

export async function GET(request: Request) {
  return rejectPublicSignup(request) ?? handler.GET(request);
}
export async function POST(request: Request) {
  const rejected = rejectPublicSignup(request);
  if (rejected) return rejected;
  const pathname = new URL(request.url).pathname;
  if (pathname.endsWith("/change-password")) {
    let body: unknown;
    try { body = await request.clone().json(); } catch { return Response.json({ message: "Cerere invalidă." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ message: "Cerere invalidă." }, { status: 400 });
    const headers = new Headers(request.headers);
    headers.set("content-type", "application/json");
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    return handler.POST(new Request(request.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...(body as Record<string, unknown>), revokeOtherSessions: true }),
    }));
  }
  return handler.POST(request);
}
