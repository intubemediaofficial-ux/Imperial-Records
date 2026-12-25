import { checkAdmin } from "@/lib/store";
import { setSessionCookie } from "@/lib/auth";
import { RateLimiter, forbiddenOrigin, getClientIp, verifySameOrigin } from "@/lib/security";

const loginLimiter = new RateLimiter(8, 10 * 60 * 1000);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) return forbiddenOrigin();
  const ip = getClientIp(request);
  if (loginLimiter.isLimited(ip)) {
    return Response.json({ error: "Too many attempts. Try again in 10 minutes." }, { status: 429 });
  }
  const { email = "", password = "" } = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
  if (!(await checkAdmin(String(email), String(password)))) {
    loginLimiter.hit(ip);
    return Response.json({ error: "Invalid email or password" }, { status: 401 });
  }
  loginLimiter.reset(ip);
  await setSessionCookie(String(email).trim().toLowerCase());
  return Response.json({ ok: true });
}
