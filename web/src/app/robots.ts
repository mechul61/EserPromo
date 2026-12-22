import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
import { getSiteSettings } from "@/lib/site-settings";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = siteUrl();
  const settings = await getSiteSettings();
  if (!settings.seo.allowIndexing) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
      sitemap: `${base}/sitemap.xml`,
    };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          "/arama/",
          "/*?*renk=",
          "/*?*ebat=",
          "/hesabim",
          "/giris",
          "/kayit",
          "/sifremi-unuttum",
          "/sifre-yenile",
          "/sepet",
          "/odeme",
          "/siparislerim",
          "/wp-admin/",
          "/wp-includes/",
          "/wp-content/",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
