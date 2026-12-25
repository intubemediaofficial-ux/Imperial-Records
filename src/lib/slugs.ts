type Sluggable = { slug: string; name?: string; title?: string };

const toSlug = (s: string) =>
  s.toLowerCase().normalize("NFKC").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

/** Gives every item a non-empty, unique slug so its page URL works. Existing unique slugs are kept as they are. */
export function fillSlugs(items: Sluggable[] | undefined) {
  if (!Array.isArray(items)) return;
  const used = new Set<string>();
  items.forEach((item, i) => {
    const base = String(item.slug || "").trim() || toSlug(item.name || item.title || "") || `item-${i + 1}`;
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    item.slug = slug;
  });
}
