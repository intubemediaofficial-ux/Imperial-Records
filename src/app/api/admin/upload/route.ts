import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { getSession, unauthorized } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/store";
import { detectImageType, forbiddenOrigin, verifySameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) return forbiddenOrigin();
  if (!(await getSession())) return unauthorized();
  const form = await request.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) return Response.json({ error: "No file" }, { status: 400 });
  if (files.length > 20) return Response.json({ error: "Maximum 20 files per upload" }, { status: 400 });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const urls: string[] = [];
  for (const file of files) {
    if (file.size > 15 * 1024 * 1024) return Response.json({ error: `${file.name} is larger than 15MB` }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buf);
    if (!detected) return Response.json({ error: `Unsupported or invalid image: ${file.name}` }, { status: 400 });
    const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${detected.ext}`;
    await fs.writeFile(path.join(UPLOAD_DIR, name), buf);
    urls.push(`/uploads/${name}`);
  }
  return Response.json({ urls });
}
