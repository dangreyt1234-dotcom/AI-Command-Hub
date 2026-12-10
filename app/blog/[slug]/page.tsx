import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { readingMinutes } from '@/lib/blog';
import { founder } from '@/lib/site-content';
import { BLOG_DOMAIN, fmtDate, getHeyCatchArticle, sanitizeArticleHtml, withTableOfContents } from '@/lib/heycatch-blog';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';
import { articleReadMinutes, getArticleBySlug } from '@/lib/articles';

export const dynamic = 'force-dynamic';

const RTL = ['ar', 'he', 'fa', 'ur'];

type View = {
  slug: string; title: string; description?: string; date?: string; modified?: string; readTime: number;
  html: string; language?: string; image?: string; jsonLd: Record<string, unknown>;
};

async function loadPost(slug: string): Promise<View | null> {
  const canonical = `${BLOG_DOMAIN}/blog/${slug}`;
  const a = await getHeyCatchArticle(slug);
  if (a && a.content_html !== undefined) {
    const jsonLd = a.jsonLd && Object.keys(a.jsonLd).length ? { ...a.jsonLd } : {};
    if (Object.keys(jsonLd).length && !jsonLd.url) { jsonLd.url = canonical; jsonLd.mainEntityOfPage = canonical; }
    return {
      slug: a.slug, title: a.title, description: a.meta_description || undefined, date: a.published_at || a.published,
      modified: a.updated_at || a.updated, readTime: a.read_time, html: withTableOfContents(sanitizeArticleHtml(a.content_html)),
      language: a.language, image: a.hero_image_url || a.featured_image || undefined, jsonLd,
    };
  }
  const s = getArticleBySlug(slug);
  if (s) {
    return {
      slug: s.slug, title: s.title, description: s.excerpt, date: s.date, modified: s.date, readTime: articleReadMinutes(s), html: s.body,
      jsonLd: {
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: s.title, description: s.excerpt,
        datePublished: s.date, dateModified: s.date, url: canonical, mainEntityOfPage: canonical,
        author: { '@type': 'Person', name: founder.name, url: `${BLOG_DOMAIN}/about` },
        publisher: { '@type': 'Organization', name: 'AI Command Hub', logo: { '@type': 'ImageObject', url: `${BLOG_DOMAIN}/icon-512.png` } },
      },
    };
  }
  const p = await prisma.blogPost.findFirst({ where: { slug, status: 'PUBLISHED' } }).catch(() => null);
  if (!p) return null;
  return {
    slug: p.slug, title: p.title, description: p.excerpt ?? undefined, date: p.publishedAt?.toISOString(), modified: p.updatedAt.toISOString(),
    readTime: readingMinutes(p.contentHtml), html: p.contentHtml,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.excerpt,
      datePublished: p.publishedAt?.toISOString(), dateModified: p.updatedAt.toISOString(), url: canonical, mainEntityOfPage: canonical,
      author: { '@type': 'Person', name: founder.name, url: `${BLOG_DOMAIN}/about` },
      publisher: { '@type': 'Organization', name: 'AI Command Hub', logo: { '@type': 'ImageObject', url: `${BLOG_DOMAIN}/icon-512.png` } },
    },
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await loadPost(slug);
  if (!post) return { title: 'Article not found — AI Command Hub' };
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `${BLOG_DOMAIN}/blog/${post.slug}` },
    openGraph: { type: 'article', title: post.title, description: post.description, url: `${BLOG_DOMAIN}/blog/${post.slug}`, publishedTime: post.date, modifiedTime: post.modified },
    twitter: { title: post.title, description: post.description },
    icons: { icon: '/logo-mark.svg' },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [session, post] = await Promise.all([auth(), loadPost(slug)]);
  if (!post) notFound();
  const signedIn = !!session?.user;
  const lang = post.language && post.language !== 'en' ? post.language : undefined;
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      {Object.keys(post.jsonLd).length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(post.jsonLd).replace(/</g, '\\u003c') }} />
      )}
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-14">
        <Link href="/blog" className="text-sm font-semibold text-blue-400 hover:text-blue-300">← All articles</Link>
        <div lang={lang} dir={lang && RTL.includes(lang) ? 'rtl' : undefined}>
          <h1 className="mt-6 font-display text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{post.title}</h1>
          <p className="mt-4 text-sm text-slate-500">{post.date ? `${fmtDate(post.date)} · ` : ''}{post.readTime} min read</p>
          {post.image && (
            <img src={post.image} alt={post.title} className="mt-8 w-full rounded-2xl bg-white/5 object-cover" />
          )}
          <article className="blog-content mt-10" dangerouslySetInnerHTML={{ __html: post.html }} />
        </div>
        <div className="mt-16 rounded-2xl bg-blue-500/10 p-8 ring-1 ring-blue-500/20">
          <h2 className="font-display text-xl font-bold text-white">Put a team of AI agents to work on your business</h2>
          <p className="mt-2 text-slate-400">An Overseer plus 16 specialist agents, with your approval before anything spends money or goes public.</p>
          <Link href={signedIn ? '/dashboard' : '/signup'} className="mt-5 inline-flex rounded-xl bg-blue-500 px-5 py-3 font-semibold text-white hover:bg-blue-400">
            {signedIn ? 'Open your command centre' : 'Start free trial'}
          </Link>
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
