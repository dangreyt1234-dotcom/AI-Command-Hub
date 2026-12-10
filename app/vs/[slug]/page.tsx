import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, Minus, X } from 'lucide-react';
import { auth } from '@/auth';
import { vsPages } from '@/lib/vs';
import { compareColumns, compareRows } from '@/components/landing/compare';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = vsPages.find(v => v.slug === slug);
  if (!p) return {};
  return { title: p.title, description: `${p.heading} How AI Command Hub compares with ${p.them}, feature by feature.`, icons: { icon: '/logo-mark.svg' } };
}

const mark = (m: 'yes' | 'part' | 'no') =>
  m === 'yes' ? <Check className="mx-auto h-5 w-5 text-emerald-400" aria-label="Yes" />
    : m === 'part' ? <Minus className="mx-auto h-5 w-5 text-amber-400" aria-label="Partly" />
      : <X className="mx-auto h-5 w-5 text-slate-600" aria-label="No" />;

export default async function VsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = vsPages.find(v => v.slug === slug);
  if (!p) notFound();
  const session = await auth();
  const signedIn = !!session?.user;
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Comparison</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">{p.title}</h1>
        <h2 className="mt-8 font-display text-2xl font-bold text-white">{p.heading}</h2>
        <p className="mt-3 text-lg leading-relaxed text-slate-400">{p.intro}</p>

        <div className="mt-10 overflow-x-auto rounded-2xl bg-white/[0.02] ring-1 ring-white/10">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr>
                <th className="p-4 text-left font-medium text-slate-400">What you get out of the box</th>
                <th className="bg-blue-500/10 p-4 text-center font-display font-semibold text-blue-300">AI Command Hub</th>
                <th className="p-4 text-center"><span className="block font-display font-semibold text-white">{compareColumns[p.col].name}</span><span className="block text-xs font-normal text-slate-500">{compareColumns[p.col].sub}</span></th>
              </tr>
            </thead>
            <tbody>
              {compareRows.map((r, i) => (
                <tr key={r.label} className={i % 2 ? '' : 'bg-white/[0.02]'}>
                  <td className="p-4 text-slate-300">{r.label}</td>
                  <td className="bg-blue-500/10 p-4">{mark(r.marks[0])}</td>
                  <td className="p-4">{mark(r.marks[p.col])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">Based on typical out-of-the-box use. Other products change over time.</p>

        <section className="mt-14">
          <h2 className="font-display text-2xl font-bold text-white">Questions people ask</h2>
          <div className="mt-6 space-y-4">
            {p.faq.map(([q, a]) => (
              <div key={q} className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/5">
                <h3 className="font-semibold text-white">{q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{a}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-12 flex flex-col gap-3 sm:flex-row">
          <Link href={signedIn ? '/dashboard' : '/signup'} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 font-semibold text-white hover:bg-blue-400">
            {signedIn ? 'Open your command centre' : 'Start free trial'} <ArrowRight className="h-4 w-4" />
          </Link>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {vsPages.filter(v => v.slug !== p.slug).map(v => <Link key={v.slug} href={`/vs/${v.slug}`} className="font-semibold text-blue-400 hover:text-blue-300">{v.title} →</Link>)}
          </div>
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
