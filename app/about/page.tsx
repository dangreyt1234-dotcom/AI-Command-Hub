import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { auth } from '@/auth';
import { getSiteInfo } from '@/lib/site-info';
import { founder } from '@/lib/site-content';
import { SiteFooter, SiteHeader } from '@/components/landing/site-chrome';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: `About — ${founder.name}, founder of AI Command Hub`,
  description: `AI Command Hub is built and run by ${founder.name} in the UK.`,
  icons: { icon: '/logo-mark.svg' },
};

export default async function AboutPage() {
  const [session, info] = await Promise.all([auth(), getSiteInfo()]);
  const signedIn = !!session?.user;
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-16">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">About</p>
        <div className="mt-6 flex flex-col items-center gap-8 sm:flex-row sm:items-start">
          <div className="relative aspect-square w-48 shrink-0 overflow-hidden rounded-3xl bg-slate-800 shadow-2xl shadow-blue-950/50 ring-1 ring-white/10">
            <Image src={founder.photo} alt={`Photo of ${founder.name}`} fill sizes="192px" className="object-cover" priority />
          </div>
          <div className="text-center sm:text-left">
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white">{founder.name}</h1>
            <p className="mt-2 text-lg text-slate-400">{founder.role}</p>
            <p className="mt-5 leading-relaxed text-slate-300">AI Command Hub is built and run by {founder.name} in the UK.</p>
            {(founder.links.length > 0 || info.supportEmail) && (
              <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm sm:justify-start">
                {founder.links.map(l => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-400 hover:text-blue-300">{l.label}</a>)}
                {info.supportEmail && <a href={`mailto:${info.supportEmail}`} className="font-semibold text-blue-400 hover:text-blue-300"><span suppressHydrationWarning>{info.supportEmail}</span></a>}
              </div>
            )}
          </div>
        </div>

        {founder.story.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display text-2xl font-bold text-white">Why I built this</h2>
            <div className="mt-4 space-y-4 text-[17px] leading-relaxed text-slate-300">
              {founder.story.map((s, i) => <p key={i}>{s}</p>)}
            </div>
          </section>
        )}

        <div className="mt-14 flex flex-col gap-3 sm:flex-row">
          <Link href={signedIn ? '/dashboard' : '/signup'} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 font-semibold text-white hover:bg-blue-400">
            {signedIn ? 'Open your command centre' : 'Start free trial'} <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/examples" className="inline-flex items-center justify-center rounded-xl px-6 py-3.5 font-semibold text-blue-400 hover:text-blue-300">Read real agent outputs →</Link>
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
