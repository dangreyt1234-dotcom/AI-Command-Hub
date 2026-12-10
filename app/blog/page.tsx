import type { Metadata } from 'next';
import Link from 'next/link';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { readingMinutes } from '@/lib/blog';
import { BLOG_DOMAIN, fmtDate, listHeyCatchArticles } from '@/lib/heycatch-blog';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';
import { articleReadMinutes, getArticles } from '@/lib/articles';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Blog — AI Command Hub',
  description: 'Guides and ideas for solo founders and small teams running their business with AI agents.',
  alternates: { canonical: `${BLOG_DOMAIN}/blog` },
  icons: { icon: '/logo-mark.svg' },
};

type Entry = { slug: string; title: string; date: string; readTime: number; excerpt?: string };

export default async function BlogIndex() {
  const [session, hc, local] = await Promise.all([
    auth(),
    listHeyCatchArticles(),
    prisma.blogPost.findMany({ where: { status: 'PUBLISHED' }, select: { slug: true, title: true, publishedAt: true, contentHtml: true } }).catch(() => []),
  ]);
  const seen = new Set(hc.map(a => a.slug));
  const statics = getArticles().filter(a => !seen.has(a.slug));
  statics.forEach(a => seen.add(a.slug));
  const entries: Entry[] = [
    ...hc.map(a => ({ slug: a.slug, title: a.title, date: a.published_at || a.published, readTime: a.read_time })),
    ...statics.map(a => ({ slug: a.slug, title: a.title, date: a.date, readTime: articleReadMinutes(a), excerpt: a.excerpt })),
    ...local.filter(p => !seen.has(p.slug)).map(p => ({ slug: p.slug, title: p.title, date: (p.publishedAt ?? new Date(0)).toISOString(), readTime: readingMinutes(p.contentHtml) })),
  ].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const signedIn = !!session?.user;
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Blog</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white">Running a business with AI agents</h1>
        <p className="mt-4 text-lg text-slate-400">Practical guides for solo founders and small teams.</p>
        <div className="mt-12 space-y-4">
          {entries.length === 0 && <p className="rounded-2xl bg-white/[0.03] p-8 text-center text-slate-400">No articles yet — the first one is on its way.</p>}
          {entries.map(e => (
            <Link key={e.slug} href={`/blog/${e.slug}`} className="block rounded-2xl bg-white/[0.03] p-6 shadow-lg shadow-black/20 ring-1 ring-white/5 transition hover:bg-white/[0.06] hover:ring-blue-500/30">
              <h2 className="font-display text-xl font-bold text-white">{e.title}</h2>
              {e.excerpt && <p className="mt-2 text-slate-400">{e.excerpt}</p>}
              <p className="mt-2 text-xs text-slate-500">{fmtDate(e.date)} · {e.readTime} min read</p>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
