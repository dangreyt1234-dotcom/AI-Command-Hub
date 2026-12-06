import type { MetadataRoute } from 'next';
import { getArticles } from '@/lib/articles';

const BASE = 'https://aicommandhub.site';

// Google Search Console requires lastmod in the form YYYY-MM-DD.
// Never use a full ISO timestamp (e.g. 2026-12-04T10:19:43.386Z) here:
// GSC rejects it as "not correct". Clamping also stops Next.js from
// auto-filling a route's build timestamp when no lastModified is set.
function toDateOnly(value: string | Date | undefined): string {
  if (value instanceof Date) {
    // slice the leading YYYY-MM-DD out of toISOString()
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    // take the date portion of any ISO string, or pass through clean dates
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : value;
  }
  // fixed, safe default (date-only)
  return '2026-12-05';
}

// Canonical set of all public routes, each with an explicit date-only lastmod.
// Listing them explicitly prevents Next.js from auto-stamping a route's build
// timestamp (which produces the milliseconds+Z values GSC rejects).
const ROUTES: Array<{ url: string; lastModified: string; changeFrequency: 'weekly' | 'monthly'; priority: number }> = [
  { url: BASE, lastModified: '2026-12-05', changeFrequency: 'weekly', priority: 1 },
  { url: `${BASE}/about`, lastModified: '2026-12-05', changeFrequency: 'monthly', priority: 0.6 },
  { url: `${BASE}/pricing`, lastModified: '2026-12-05', changeFrequency: 'monthly', priority: 0.8 },
  { url: `${BASE}/contact`, lastModified: '2026-12-05', changeFrequency: 'monthly', priority: 0.5 },
  { url: `${BASE}/examples`, lastModified: '2026-12-05', changeFrequency: 'monthly', priority: 0.6 },
  { url: `${BASE}/blog`, lastModified: '2026-12-05', changeFrequency: 'weekly', priority: 0.7 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...ROUTES,
    ...getArticles().map((a) => ({
      url: `${BASE}/blog/${a.slug}`,
      lastModified: toDateOnly(a.date),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];
}
