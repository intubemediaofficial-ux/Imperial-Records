import crypto from "crypto";

export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1].slice(0, 64);
  }
  return "local";
}

interface RateEntry {
  count: number;
  until: number;
}

export class RateLimiter {
  private map = new Map<string, RateEntry>();
  private readonly max: number;
  private readonly windowMs: number;
  private readonly maxEntries: number;

  constructor(max: number, windowMs: number, maxEntries = 2000) {
    this.max = max;
    this.windowMs = windowMs;
    this.maxEntries = maxEntries;
  }

  private prune(now: number) {
    if (this.map.size <= this.maxEntries) return;
    for (const [k, v] of this.map) {
      if (v.until <= now) this.map.delete(k);
    }
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  isLimited(key: string): boolean {
    const now = Date.now();
    const entry = this.map.get(key);
    if (!entry) return false;
    if (entry.until <= now) {
      this.map.delete(key);
      return false;
    }
    return entry.count >= this.max;
  }

  hit(key: string): boolean {
    const now = Date.now();
    this.prune(now);
    const entry = this.map.get(key);
    if (!entry || entry.until <= now) {
      this.map.set(key, { count: 1, until: now + this.windowMs });
      return false;
    }
    entry.count += 1;
    return entry.count > this.max;
  }

  reset(key: string) {
    this.map.delete(key);
  }
}

export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim().toLowerCase();
  if (!host) return false;
  const candidate = origin || referer;
  if (!candidate) return true;
  try {
    const url = new URL(candidate);
    return url.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

export function forbiddenOrigin() {
  return Response.json({ error: "Invalid request origin" }, { status: 403 });
}

export function detectImageType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: ".png" };
  }
  if (
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61
  ) {
    return { mime: "image/gif", ext: ".gif" };
  }
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { mime: "image/webp", ext: ".webp" };
  }
  return null;
}

export function randomToken(bytes = 16): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export async function readJsonLimited<T = Record<string, unknown>>(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const cl = Number(request.headers.get("content-length") || 0);
  if (cl > maxBytes) {
    return { ok: false, response: Response.json({ error: "Payload too large" }, { status: 413 }) };
  }
  let text = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return { ok: false, response: Response.json({ error: "Payload too large" }, { status: 413 }) };
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } catch {
      return { ok: false, response: Response.json({ error: "Invalid request body" }, { status: 400 }) };
    }
  }
  try {
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return { ok: false, response: Response.json({ error: "Invalid JSON" }, { status: 400 }) };
  }
}
