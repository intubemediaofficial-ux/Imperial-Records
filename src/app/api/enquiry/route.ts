import { RateLimiter, forbiddenOrigin, getClientIp, readJsonLimited, verifySameOrigin } from "@/lib/security";
import { addEnquiry } from "@/lib/store";

const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const enquiryLimiter = new RateLimiter(10, 15 * 60 * 1000);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) return forbiddenOrigin();
  if (enquiryLimiter.hit(getClientIp(request))) {
    return Response.json({ error: "Too many enquiries submitted. Please try again later." }, { status: 429 });
  }
  const parsed = await readJsonLimited<Record<string, unknown>>(request, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data ?? {};
  if (clean(body.website)) return Response.json({ ok: true });
  const name = clean(body.name, 120);
  const phone = clean(body.phone, 30);
  if (!name || !phone) return Response.json({ error: "Name and phone are required" }, { status: 400 });
  if (phone.replace(/\D/g, "").length < 7) return Response.json({ error: "Please enter a valid phone number" }, { status: 400 });
  const enquiry = await addEnquiry({
    name,
    phone,
    email: clean(body.email, 160),
    city: clean(body.city, 120),
    subject: clean(body.subject, 120),
    link: clean(body.link, 400),
    message: clean(body.message, 3000),
  });
  return Response.json({ ok: true, id: enquiry.id });
}
