import crypto from "crypto";
import { cookies } from "next/headers";
import { getSessionVersion } from "@/lib/store";

const COOKIE_NAME = "admin_session";
const MAX_AGE = 60 * 60 * 24 * 7;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set to at least 16 characters in production");
  }
  return "dev-only-local-secret-change-me";
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionToken(email: string, version: string): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = Buffer.from(JSON.stringify({ email, exp, v: version })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined, expectedVersion?: string): { email: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: string; exp?: number; v?: string };
    if (!data.email || !data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedVersion && data.v !== expectedVersion) return null;
    return { email: data.email };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<{ email: string } | null> {
  const jar = await cookies();
  const version = await getSessionVersion();
  return verifySessionToken(jar.get(COOKIE_NAME)?.value, version);
}

export async function setSessionCookie(email: string): Promise<void> {
  const jar = await cookies();
  const version = await getSessionVersion();
  jar.set(COOKIE_NAME, createSessionToken(email, version), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function unauthorized() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
