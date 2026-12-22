import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

export function analyticsDayKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function visitorKey(day: string, visitorId: string) {
  return createHash("sha256").update(`${day}:${visitorId}`).digest("hex").slice(0, 40);
}

export async function recordPageView(visitorId: string) {
  const vid = visitorId.trim().slice(0, 80);
  if (!vid) return;
  const day = analyticsDayKey();
  const id = visitorKey(day, vid);

  await prisma.$transaction(async (tx) => {
    await tx.siteAnalyticsDay.upsert({
      where: { day },
      create: { day, pageViews: 1, visitors: 0 },
      update: { pageViews: { increment: 1 } },
    });

    const inserted = await tx.siteVisitorDay.createMany({
      data: [{ id, day }],
      skipDuplicates: true,
    });
    if (inserted.count > 0) {
      await tx.siteAnalyticsDay.update({
        where: { day },
        data: { visitors: { increment: 1 } },
      });
    }
  });
}

const BASELINE_KEY = "analytics.baseline";

type AnalyticsBaseline = { day: string; pageViews: number; visitors: number };

/** Sayaç sıfırlandığında o anki toplam, sonraki okumalardan çıkarılır. */
async function readBaseline(): Promise<AnalyticsBaseline | null> {
  const row = await prisma.siteSetting.findUnique({ where: { key: BASELINE_KEY } });
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value) as Partial<AnalyticsBaseline>;
    if (!parsed.day) return null;
    return {
      day: parsed.day,
      pageViews: Number(parsed.pageViews) || 0,
      visitors: Number(parsed.visitors) || 0,
    };
  } catch {
    return null;
  }
}

function applyBaseline<T extends { day: string; pageViews: number; visitors: number }>(
  rows: T[],
  baseline: AnalyticsBaseline | null,
): T[] {
  if (!baseline) return rows;
  return rows
    .filter((row) => row.day >= baseline.day)
    .map((row) =>
      row.day === baseline.day
        ? {
            ...row,
            pageViews: Math.max(0, row.pageViews - baseline.pageViews),
            visitors: Math.max(0, row.visitors - baseline.visitors),
          }
        : row,
    );
}

/** Mevcut toplamları taban olarak kaydeder; bundan sonra sayaç bu andan başlar. */
export async function resetAnalyticsCounters() {
  const day = analyticsDayKey();
  const today = await prisma.siteAnalyticsDay.findUnique({ where: { day } });
  const baseline: AnalyticsBaseline = {
    day,
    pageViews: today?.pageViews ?? 0,
    visitors: today?.visitors ?? 0,
  };
  await prisma.siteSetting.upsert({
    where: { key: BASELINE_KEY },
    create: { key: BASELINE_KEY, value: JSON.stringify(baseline) },
    update: { value: JSON.stringify(baseline) },
  });
  return baseline;
}

export async function sumAnalyticsRange(fromDay: string, toDayExclusive: string) {
  const baseline = await readBaseline();
  const rows = applyBaseline(
    await prisma.siteAnalyticsDay.findMany({
      where: { day: { gte: fromDay, lt: toDayExclusive } },
    }),
    baseline,
  );
  return rows.reduce(
    (acc, row) => {
      acc.pageViews += row.pageViews;
      acc.visitors += row.visitors;
      return acc;
    },
    { pageViews: 0, visitors: 0 },
  );
}

export async function listAnalyticsDays(fromDay: string, toDayExclusive: string) {
  const baseline = await readBaseline();
  const rows = await prisma.siteAnalyticsDay.findMany({
    where: { day: { gte: fromDay, lt: toDayExclusive } },
    orderBy: { day: "asc" },
  });
  return applyBaseline(rows, baseline);
}
