import type { MetadataRoute } from "next";

// Bumped when the public pages change, so crawlers are not told every page changed every time they ask.
const LAST_UPDATED = new Date("2026-12-29");

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://proptmate.zkmholdingslimited.com";

  // Only public, unauthenticated pages belong here — dashboard/portal pages require login
  // and shouldn't be indexed or crawled at all.
  const routes = ["", "/about", "/features", "/pricing", "/help", "/contact", "/download", "/privacy", "/terms", "/cookies", "/login", "/signup"];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: LAST_UPDATED,
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.6,
  }));
}
