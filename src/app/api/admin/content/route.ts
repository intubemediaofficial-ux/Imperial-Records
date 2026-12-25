import { forbiddenOrigin, verifySameOrigin } from "@/lib/security";
import { revalidatePath } from "next/cache";
import { getSession, unauthorized } from "@/lib/auth";
import { getContent, saveContent } from "@/lib/store";
import { fillSlugs } from "@/lib/slugs";
import type { SiteContent } from "@/lib/siteContent";

export async function GET() {
  if (!(await getSession())) return unauthorized();
  return Response.json(await getContent());
}

export async function PUT(request: Request) {
  if (!verifySameOrigin(request)) return forbiddenOrigin();
  if (!(await getSession())) return unauthorized();
  const body = (await request.json().catch(() => null)) as SiteContent | null;
  if (!body || typeof body !== "object" || !body.settings || !Array.isArray(body.releases) || !Array.isArray(body.categories)) {
    return Response.json({ error: "Invalid content" }, { status: 400 });
  }
  const newCategories = body.categories.filter((c) => !c.slug?.trim());
  for (const list of [body.categories, body.artists, body.services]) fillSlugs(list);
  if (newCategories.length === 1) {
    body.releases = body.releases.map((r) => (r.category?.trim() ? r : { ...r, category: newCategories[0].slug }));
  }
  await saveContent(body);
  revalidatePath("/", "layout");
  return Response.json({ ok: true, content: body });
}
