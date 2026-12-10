import sanitizeHtml from 'sanitize-html';
import { prisma } from '@/lib/db';

export const BLOG_DOMAIN = 'https://aicommandhub.site';
const API = process.env.HEYCATCH_API_BASE || 'https://api.heycatch.ai/v1';
const REVALIDATE = 120;

export type HcArticle = {
  id: string; slug: string; title: string; meta_description: string; published: string; updated: string;
  read_time: number; keywords: string[]; featured_image: string; hero_image_url: string; language: string;
  published_at: string; updated_at: string; content_html?: string; jsonLd?: Record<string, unknown>;
};

// Last good answers, served when the API errors or times out.
const lastGood = new Map<string, unknown>();

async function hcGet<T>(path: string, params: Record<string, string> = {}): Promise<{ status: number; data: T | null }> {
  const key = process.env.HEYCATCH_API_KEY;
  if (!key) return { status: 0, data: null };
  const url = `${API}${path}?${new URLSearchParams({ key, ...params })}`;
  const cacheId = `${path}?${new URLSearchParams(params)}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(8000) });
      if (res.status === 429 && attempt === 0) {
        const wait = Math.min(Number(res.headers.get('retry-after')) || 2, 10);
        await new Promise(r => setTimeout(r, wait * 1000));
        continue;
      }
      if (!res.ok) {
        if (res.status !== 404) console.error(`HeyCatch ${path} returned ${res.status}`);
        return { status: res.status, data: res.status === 404 ? null : ((lastGood.get(cacheId) as T) ?? null) };
      }
      const data = (await res.json()) as T;
      lastGood.set(cacheId, data);
      return { status: 200, data };
    } catch (e) {
      console.error(`HeyCatch ${path} failed:`, e);
      return { status: 0, data: (lastGood.get(cacheId) as T) ?? null };
    }
  }
  return { status: 429, data: (lastGood.get(cacheId) as T) ?? null };
}

type ListRes = { articles: HcArticle[]; total: number };

export async function listHeyCatchArticles(): Promise<HcArticle[]> {
  const all: HcArticle[] = [];
  for (let offset = 0; offset < 5000; offset += 50) {
    const { data } = await hcGet<ListRes>('/articles', { limit: '50', offset: String(offset) });
    if (!data) break;
    all.push(...data.articles);
    if (data.articles.length === 0 || all.length >= data.total) break;
  }
  return all;
}

export async function getHeyCatchArticle(slug: string): Promise<HcArticle | null> {
  const { data } = await hcGet<{ article: HcArticle }>(`/articles/${encodeURIComponent(slug)}`);
  return data?.article ?? null;
}

// True when there is at least one article to show (HeyCatch or a post published from the dashboard).
export async function blogHasArticles(): Promise<boolean> {
  const [{ data }, local] = await Promise.all([
    hcGet<ListRes>('/articles', { limit: '1', offset: '0' }),
    prisma.blogPost.count({ where: { status: 'PUBLISHED' } }).catch(() => 0),
  ]);
  return (data?.total ?? 0) > 0 || local > 0;
}

export function sanitizeArticleHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: { a: ['href', 'title', 'target', 'rel'], h2: ['id'], h3: ['id'] },
    allowedSchemes: ['http', 'https', 'mailto'],
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decode = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

// Inserts a table of contents after the Key takeaways list (or at the top when there are no takeaways).
export function withTableOfContents(safeHtml: string) {
  const heads = [...safeHtml.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].filter(m => m[1] !== 'faq');
  if (heads.length === 0) return safeHtml;
  const toc = `<nav class="blog-toc" aria-label="Table of contents"><h2>Table of contents</h2><ol>${heads
    .map(m => `<li><a href="#${esc(m[1])}">${esc(decode(m[2]))}</a></li>`).join('')}</ol></nav>`;
  const kt = safeHtml.match(/<h2>\s*Key takeaways\s*<\/h2>\s*<(ul|ol)>[\s\S]*?<\/\1>/i);
  if (kt && kt.index !== undefined) {
    const end = kt.index + kt[0].length;
    return safeHtml.slice(0, end) + toc + safeHtml.slice(end);
  }
  return toc + safeHtml;
}

export const fmtDate = (iso: string | Date) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
