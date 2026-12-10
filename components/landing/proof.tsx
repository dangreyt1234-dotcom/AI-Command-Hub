import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Quote as QuoteIcon } from 'lucide-react';
import { founder, proof } from '@/lib/site-content';

export function ProofStrip() {
  const { quotes, usageLine, thirdParty } = proof;
  return (
    <section id="proof" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-6xl px-5">
        {quotes.length > 0 && (
          <>
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex -space-x-3">
                {quotes.filter(q => q.photo).map(q => (
                  <span key={q.name} className="relative h-11 w-11 overflow-hidden rounded-full bg-slate-800 ring-2 ring-[#060B18]">
                    <Image src={q.photo!} alt={`${q.name}, ${q.role}`} fill sizes="44px" className="object-cover" />
                  </span>
                ))}
              </div>
              {usageLine && <p className="font-display text-lg font-semibold text-white">{usageLine}</p>}
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {quotes.slice(0, 3).map(q => (
                <figure key={q.name} className="rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/5">
                  <QuoteIcon className="h-5 w-5 text-blue-400" aria-hidden="true" />
                  <blockquote className="mt-3 text-[15px] leading-relaxed text-slate-200">{q.outcome}</blockquote>
                  <figcaption className="mt-4 text-sm text-slate-400"><span className="font-semibold text-white">{q.name}</span>, {q.role}</figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
        {quotes.length === 0 && usageLine && <p className="text-center font-display text-lg font-semibold text-white">{usageLine}</p>}

        <div className={`${quotes.length || usageLine ? 'mt-10' : ''} flex flex-col items-center gap-5 rounded-2xl bg-white/[0.03] p-6 text-center ring-1 ring-white/5 sm:flex-row sm:text-left`}>
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-slate-800 ring-2 ring-blue-400/30">
            <Image src={founder.photo} alt={`${founder.name}, founder of AI Command Hub`} fill sizes="64px" className="object-cover" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Who’s behind it</p>
            <p className="mt-1 text-slate-300">AI Command Hub is built and run by <span className="font-semibold text-white">{founder.name}</span> in the UK.</p>
          </div>
          <div className="flex flex-col gap-2 text-sm sm:items-end">
            <Link href="/about" className="font-semibold text-blue-400 hover:text-blue-300">Meet the founder →</Link>
            <Link href="/examples" className="inline-flex items-center gap-1 font-semibold text-blue-400 hover:text-blue-300">Read real agent outputs <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </div>

        {thirdParty.length > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-500">As seen in</span>
            {thirdParty.map(t => (
              <a key={t.href} href={t.href} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                {t.label} <span className="text-slate-500">· {t.date}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
