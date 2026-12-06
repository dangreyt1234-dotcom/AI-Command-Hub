import type { MetadataRoute } from 'next';
import { getArticles } from '@/lib/articles';

const BASE = 'https://aicommandhub.site';

// Google Search Console wants date-only lastmod values (YYYY-MM-DD).
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BASE, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/blog`, changeFrequency: 'weekly', priority: 0.6 },
    ...getArticles().map((a) => ({
      url: `${BASE}/blog/${a.slug}`,
      lastModified: a.date,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
  ];
}
