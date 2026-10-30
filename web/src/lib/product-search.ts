import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { productPath } from "@/lib/seo/urls";

export function normalizeSearchQuery(raw: string) {
  return raw.trim().slice(0, 80);
}

export type SearchSuggestion = {
  id: number;
  href: string;
  label: string;
  image: string;
};

const SUGGEST_LIMIT = 10;

function suggestionScore(query: string, sku: string, label: string) {
  const q = query.toLocaleLowerCase("tr-TR");
  const code = sku.toLocaleLowerCase("tr-TR");
  const name = label.toLocaleLowerCase("tr-TR");
  if (code === q) return 0;
  if (code.startsWith(q)) return 1;
  if (name.startsWith(q)) return 2;
  if (code.includes(q)) return 3;
  if (name.includes(q)) return 4;
  return 5;
}

export async function suggestProducts(raw: string): Promise<SearchSuggestion[]> {
  const q = normalizeSearchQuery(raw);
  if (q.length < 2) return [];

  const where: Prisma.ProductWhereInput = {
    isActive: true,
    removed: false,
    OR: [
      { name: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
      { color: { contains: q, mode: "insensitive" } },
      { category: { name: { contains: q, mode: "insensitive" } } },
    ],
  };

  const select = {
    id: true,
    slug: true,
    sku: true,
    skuGroup: true,
    name: true,
    title: true,
    isGroupPrimary: true,
    images: {
      orderBy: { sortOrder: "asc" as const },
      take: 1,
      select: { localPath: true },
    },
  };

  const [exact, rows] = await Promise.all([
    prisma.product.findFirst({
      where: { isActive: true, removed: false, sku: { equals: q, mode: "insensitive" } },
      select,
    }),
    prisma.product.findMany({
      where,
      select,
      orderBy: [{ isGroupPrimary: "desc" }, { name: "asc" }],
      take: 40,
    }),
  ]);

  const merged = exact ? [exact, ...rows.filter((row) => row.id !== exact.id)] : rows;

  const ranked = merged
    .map((row) => {
      const title = (row.title || row.name).trim();
      const label = title.toLocaleLowerCase("tr-TR").includes(row.sku.toLocaleLowerCase("tr-TR"))
        ? title
        : `${row.sku} ${title}`;
      return {
        row,
        label,
        score: suggestionScore(q, row.sku, label),
      };
    })
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.row.isGroupPrimary !== b.row.isGroupPrimary) return a.row.isGroupPrimary ? -1 : 1;
      return a.label.localeCompare(b.label, "tr");
    });

  const seen = new Set<string>();
  const items: SearchSuggestion[] = [];
  for (const item of ranked) {
    if (seen.has(item.row.skuGroup)) continue;
    seen.add(item.row.skuGroup);
    items.push({
      id: item.row.id,
      href: `${productPath(item.row.slug)}/`,
      label: item.label,
      image: mediaUrl(item.row.images[0]?.localPath) ?? "/brand/logo.png",
    });
    if (items.length >= SUGGEST_LIMIT) break;
  }
  return items;
}
