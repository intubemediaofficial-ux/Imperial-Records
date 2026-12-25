import { forbiddenOrigin, verifySameOrigin } from "@/lib/security";
import { clearSessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) return forbiddenOrigin();
  await clearSessionCookie();
  return Response.json({ ok: true });
}
