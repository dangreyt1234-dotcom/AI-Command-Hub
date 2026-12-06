import Link from 'next/link';
import { getArticles } from '@/lib/articles';

export const metadata = { title: 'Blog — AI Command Hub' };

export default async function BlogPage() {
  const articles = getArticles();
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <header className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Insights &amp; Guides</h1>
        <p className="mt-4 text-lg text-slate-600">
          Practical strategies for solo founders and B2B SaaS operators leveraging AI automation.
        </p>
      </header>
      <div className="space-y-8">
        {articles.map((article) => (
          <Link key={article.slug} href={`/blog/${article.slug}`} className="group block">
            <article className="rounded-xl border border-slate-200 p-6 transition hover:shadow-md">
              <h2 className="text-2xl font-semibold group-hover:text-slate-900">{article.title}</h2>
              <p className="mt-2 text-slate-600">{article.excerpt}</p>
              <p className="mt-4 text-sm text-slate-400">
                {article.date} · {article.readTime}
              </p>
            </article>
          </Link>
        ))}
      </div>
    </div>
  );
}
