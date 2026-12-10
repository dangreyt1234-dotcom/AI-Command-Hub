import type { MetadataRoute } from 'next';
import { vsPages } from '@/lib/vs';
import { siteUrl } from '@/lib/site-url';
import { prisma } from '@/lib/db';
import { listHeyCatchArticles } from '@/lib/heycatch-blog';
import { getArticles } from '@/lib/articles';

// Google Search Console wants date-only lastmod values (YYYY-MM-DD).
const day = (v: unknown) => { if (!v) return undefined; const d = new Date(v as string); return isNaN(+d) ? undefined : d.toISOString().slice(0, 10); };

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = await siteUrl();
  const paths = ['', '/pricing', '/examples', '/about', ...vsPages.map(v => `/vs/${v.slug}`), '/legal/privacy', '/legal/subscriptions', '/legal/cancellation', '/legal/refunds'];
  const posts = await prisma.blogPost.findMany({ where: { status: 'PUBLISHED' }, select: { slug: true, updatedAt: true } }).catch(e => { console.error('Sitemap blog query failed:', e); return []; });
  const hc = await listHeyCatchArticles();
  const articles = getArticles();
  const hcSlugs = new Set(hc.map(a => a.slug));
  const staticSlugs = new Set(articles.filter(a => !hcSlugs.has(a.slug)).map(a => a.slug));
  return [
    ...[...paths, '/blog'].map(p => ({ url: `${base}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : p === '/pricing' ? 0.9 : 0.6 })),
    ...hc.map(a => ({ url: `${base}/blog/${a.slug}`, lastModified: day(a.updated || a.updated_at), changeFrequency: 'monthly' as const, priority: 0.7 })),
    ...articles.filter(a => staticSlugs.has(a.slug)).map(a => ({ url: `${base}/blog/${a.slug}`, lastModified: a.date, changeFrequency: 'monthly' as const, priority: 0.7 })),
    ...posts.filter(p => !hcSlugs.has(p.slug) && !staticSlugs.has(p.slug)).map(p => ({ url: `${base}/blog/${p.slug}`, lastModified: day(p.updatedAt), changeFrequency: 'monthly' as const, priority: 0.7 })),
  ];
}
