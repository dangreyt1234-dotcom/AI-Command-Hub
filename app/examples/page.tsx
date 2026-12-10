import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Bot } from 'lucide-react';
import { auth } from '@/auth';
import showcase from '@/data/showcase.json';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';
import { Markdown } from '@/components/landing/markdown';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Examples of agent work — AI Command Hub',
  description: 'Real, unedited outputs from AI Command Hub agents working on a sample business brief.',
  icons: { icon: '/logo-mark.svg' },
};

export default async function ExamplesPage() {
  const session = await auth();
  const signedIn = !!session?.user;
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Examples</p>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Work the agents actually produced</h1>
        <p className="mt-5 text-lg text-slate-400">We gave six of the specialist agents the same short brief. Below is what each one handed back — real outputs, unedited, using the same instructions the agents use in your command centre.</p>

        <div className="mt-10 rounded-2xl bg-blue-500/10 p-6 ring-1 ring-blue-400/20">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">The brief (a fictional business)</p>
          <p className="mt-2 leading-relaxed text-blue-50">{showcase.brief.replace(/^Sample business brief:\s*/, '')}</p>
        </div>

        <nav className="mt-8 flex flex-wrap gap-2" aria-label="Jump to an example">
          {showcase.examples.map(e => (
            <a key={e.slug} href={`#${e.slug}`} className="rounded-full bg-white/5 px-3 py-1.5 text-sm text-slate-300 ring-1 ring-white/10 hover:text-white">{e.agent}</a>
          ))}
        </nav>

        <div className="mt-10 space-y-8">
          {showcase.examples.map(e => (
            <article key={e.slug} id={e.slug} className="scroll-mt-24 rounded-2xl bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 shadow-lg shadow-black/20 ring-1 ring-white/10 sm:p-8">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300"><Bot className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-xl font-semibold text-white">{e.title}</h2>
                  <p className="text-sm text-slate-400">{e.agent} · <span className="font-mono text-xs">{e.model}</span></p>
                </div>
              </div>
              <p className="mt-4 rounded-xl bg-white/[0.03] px-4 py-3 text-sm text-slate-400 ring-1 ring-white/5"><span className="font-semibold text-slate-300">Task given: </span>{e.task}</p>
              <div className="mt-5"><Markdown>{e.output}</Markdown></div>
            </article>
          ))}
        </div>

        <div className="mt-14 text-center">
          <p className="text-slate-400">In your command centre the Overseer chains this work together, shares it on the Blackboard and only asks you when money, contracts or customers are involved.</p>
          <Link href={signedIn ? '/dashboard' : '/signup'} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 font-semibold text-white shadow-xl shadow-blue-500/30 hover:bg-blue-400">
            {signedIn ? 'Open your command centre' : 'Start free trial'} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
