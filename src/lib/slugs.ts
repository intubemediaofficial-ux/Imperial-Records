type Sluggable = { slug: string; name?: string; title?: string };

const toSlug = (s: string) =>
  s.toLowerCase().normalize("NFKC").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

/**
 * Gives every item a non-empty, unique slug so its page URL works. Slugs already typed or published are
 * reserved first, so a new item can never take over an existing URL.
 */
export function fillSlugs(items: Sluggable[] | undefined) {
  if (!Array.isArray(items)) return;
  const used = new Set<string>();
  const blank = items.filter((item) => {
    const slug = String(item.slug || "").trim();
    if (!slug || used.has(slug)) return true;
    used.add(slug);
    item.slug = slug;
    return false;
  });
  for (const item of blank) {
    const base = String(item.slug || "").trim() || toSlug(item.name || item.title || "") || "item";
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    item.slug = slug;
  }
}
