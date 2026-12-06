import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getArticleBySlug, getArticles } from '@/lib/articles';

export function generateStaticParams() {
  return getArticles().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) return { title: 'Article not found — AI Command Hub' };
  return { title: `${article.title} — AI Command Hub`, description: article.excerpt };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) notFound();
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <Link href="/blog" className="text-sm font-semibold text-slate-500 hover:text-slate-900">← All articles</Link>
      <h1 className="mt-6 text-4xl font-bold tracking-tight">{article.title}</h1>
      <p className="mt-4 text-sm text-slate-400">{article.date} · {article.readTime}</p>
      <article className="prose prose-slate mt-10 max-w-none" dangerouslySetInnerHTML={{ __html: article.body }} />
    </div>
  );
}
