'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Mail, CheckCircle2, Loader2 } from 'lucide-react';
import { visitorId } from '@/components/analytics-tracker';

export function SubscribeForm({ source = 'landing' }: { source?: string }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setState('sending');
    try {
      const res = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name, company, source, visitorId: visitorId() }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error ?? 'Something went wrong — please try again.'); setState('idle'); return; }
      setState('done');
    } catch (err) {
      console.error('subscribe failed', err);
      setError('Something went wrong — please try again.');
      setState('idle');
    }
  };

  return (
    <section id="subscribe" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-3xl px-5">
        <div className="rounded-3xl bg-gradient-to-br from-blue-500/10 to-white/[0.02] p-8 text-center shadow-xl ring-1 ring-white/10 sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-300"><Mail className="h-6 w-6" /></div>
          <h2 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">Not ready yet? Get the playbooks by email.</h2>
          <p className="mx-auto mt-3 max-w-xl text-slate-400">Practical ways to run a business with a team of AI agents — real examples, prompts and lessons. Occasional emails, no spam.</p>
          {state === 'done' ? (
            <p className="mt-7 inline-flex items-center gap-2 rounded-xl bg-emerald-500/10 px-5 py-3 font-medium text-emerald-300 ring-1 ring-emerald-500/20"><CheckCircle2 className="h-5 w-5" /> You’re on the list. Thank you!</p>
          ) : (
            <form onSubmit={submit} className="mx-auto mt-7 flex max-w-md flex-col gap-3 sm:flex-row">
              <input type="text" name="company" value={company} onChange={e => setCompany(e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <label htmlFor="subscribe-name" className="sr-only">Name</label>
              <input id="subscribe-name" type="text" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" className="min-w-0 flex-1 rounded-xl bg-[#060B18] px-4 py-3.5 text-white placeholder:text-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <label htmlFor="subscribe-email" className="sr-only">Email address</label>
              <input id="subscribe-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@business.co.uk" className="min-w-0 flex-1 rounded-xl bg-[#060B18] px-4 py-3.5 text-white placeholder:text-slate-500 ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <button type="submit" disabled={state === 'sending'} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500 disabled:opacity-60">
                {state === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />} Subscribe
              </button>
            </form>
          )}
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          <p className="mt-4 text-xs text-slate-500">Unsubscribe any time with one click. See our <Link href="/legal/privacy" className="underline hover:text-slate-300">privacy policy</Link>.</p>
        </div>
      </div>
    </section>
  );
}
