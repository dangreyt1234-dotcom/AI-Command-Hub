import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Crown, Minus } from 'lucide-react';
import { auth } from '@/auth';
import { getSiteInfo, type PublicTier } from '@/lib/site-info';
import { SiteFooter, SiteHeader, policyLinks } from '@/components/landing/site-chrome';
import { siteUrl } from '@/lib/site-url';

const faqs: [string, string][] = [
  ['What happens when my trial ends?', 'Your agents pause until you choose a plan. Your work, memory and settings are kept.'],
  ['Can I cancel?', 'Yes. Cancel any time from Plan & Billing. You keep access until the end of the period you have paid for.'],
  ['What is the founding member offer?', 'A one-off payment for lifetime access, open only to a limited number of early members.'],
  ['What currency are prices in?', 'Pounds sterling. The full amount is shown at checkout before you pay.'],
];

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pricing — AI Command Hub',
  description: 'Free trial, Pro, Team and Founding Member Lifetime plans for AI Command Hub, plus exactly how AI usage is measured and charged.',
  icons: { icon: '/logo-mark.svg' },
};

const gbp = (p: number) => `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const money = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: n < 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const blurbs: Record<PublicTier['key'], { tagline: string; points: string[] }> = {
  TRIAL: { tagline: 'Try the whole command centre', points: ['All 17 agents, loops, chat and briefings', 'Approval gates and budget caps switched on', 'No card needed — nothing renews'] },
  PRO: { tagline: 'For one founder running the business', points: ['Everything in the trial, without the time limit', 'Billed monthly, cancel any time', 'Manage or cancel yourself in Plan & Billing'] },
  TEAM: { tagline: 'For a small team working together', points: ['Everything in Pro', 'Billed monthly, cancel any time', 'Suited to teams sharing one command centre'] },
  LIFETIME: { tagline: 'Pay once, keep access for good', points: ['Everything in Pro for the life of the product', 'One payment — no renewals', 'Founding member badge and limited places'] },
};

function priceLabel(t: PublicTier) {
  if (t.key === 'TRIAL') return { main: '£0', sub: '' };
  if (t.amountPence == null || !t.onSale) return { main: 'Coming soon', sub: '' };
  return { main: gbp(t.amountPence), sub: t.interval ? ` / ${t.interval}` : ' one-off' };
}

export default async function PricingPage() {
  const [session, info] = await Promise.all([auth(), getSiteInfo()]);
  const signedIn = !!session?.user;
  const { tiers, founding, trialDays } = info;
  const order: PublicTier['key'][] = ['TRIAL', 'PRO', 'TEAM', 'LIFETIME'];
  const sorted = order.map(k => tiers.find(t => t.key === k)).filter(Boolean) as PublicTier[];
  const cta = (t: PublicTier) => {
    if (t.key === 'TRIAL') return signedIn ? { href: '/dashboard', label: 'Open dashboard' } : { href: '/signup', label: 'Start free trial' };
    if (!t.onSale) return null;
    return signedIn ? { href: '/dashboard/billing', label: t.key === 'LIFETIME' ? 'Become a founding member' : 'Upgrade' } : { href: '/signup', label: 'Start with the free trial' };
  };

  const rows: { label: string; v: Record<PublicTier['key'], string | boolean> }[] = [
    { label: 'Price', v: Object.fromEntries(sorted.map(t => { const p = priceLabel(t); return [t.key, p.main + p.sub]; })) as Record<PublicTier['key'], string> },
    { label: 'How you pay', v: { TRIAL: 'Nothing', PRO: 'Monthly subscription', TEAM: 'Monthly subscription', LIFETIME: 'One payment' } },
    { label: 'How long access lasts', v: { TRIAL: `${trialDays} days`, PRO: 'While subscribed', TEAM: 'While subscribed', LIFETIME: 'For the life of the product' } },
    { label: 'Renews automatically', v: { TRIAL: false, PRO: true, TEAM: true, LIFETIME: false } },
    { label: 'Card needed', v: { TRIAL: false, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Overseer + 16 specialist agents', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Tasks, teams, loops and chat', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Blackboard, memory and briefings', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Hard approval gates', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Budget caps and usage tracking', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Bring your own OpenRouter models', v: { TRIAL: true, PRO: true, TEAM: true, LIFETIME: true } },
    { label: 'Intended for', v: { TRIAL: 'Trying it out', PRO: 'One person', TEAM: 'A small team', LIFETIME: 'Early backers' } },
    { label: 'Cancel', v: { TRIAL: 'Nothing to cancel', PRO: 'Any time, ends at period end', TEAM: 'Any time, ends at period end', LIFETIME: 'Not applicable' } },
    { label: 'Refunds', v: { TRIAL: 'Not applicable', PRO: '14-day cooling-off', TEAM: '14-day cooling-off', LIFETIME: '14 days from purchase' } },
    { label: 'Founding member badge', v: { TRIAL: false, PRO: false, TEAM: false, LIFETIME: true } },
  ];

  const base = await siteUrl();
  const jsonLd = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'AI Command Hub', url: base, logo: `${base}/logo-mark.svg` },
    {
      '@context': 'https://schema.org', '@type': 'Product', name: 'AI Command Hub', url: `${base}/pricing`,
      description: 'An Overseer and 16 specialist AI agents that plan, run and report on the work of your business, with approval gates and budget caps.',
      brand: { '@type': 'Brand', name: 'AI Command Hub' },
      offers: sorted.filter(t => t.key === 'TRIAL' || (t.onSale && t.amountPence != null)).map(t => ({
        '@type': 'Offer', name: t.name, priceCurrency: 'GBP', price: t.key === 'TRIAL' ? '0' : ((t.amountPence ?? 0) / 100).toFixed(2), url: `${base}/pricing`, availability: 'https://schema.org/InStock',
      })),
    },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];

  const cell = (v: string | boolean) => typeof v === 'boolean'
    ? (v ? <Check className="mx-auto h-4 w-4 text-emerald-400" aria-label="Yes" /> : <Minus className="mx-auto h-4 w-4 text-slate-600" aria-label="No" />)
    : <span>{v}</span>;

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader signedIn={signedIn} />
      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.16),transparent_60%)]" aria-hidden="true" />
          <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-16 text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Pricing</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Simple plans. Usage you can see.</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-400">Start with a {trialDays}-day free trial of everything. Every plan includes every feature — you choose how you’d like to pay.</p>
            {!signedIn && (
              <div className="mx-auto mt-8 flex max-w-2xl flex-col items-center gap-3 rounded-2xl bg-blue-500/10 p-5 ring-1 ring-blue-400/30 sm:flex-row sm:justify-between sm:text-left">
                <div>
                  <p className="font-display text-lg font-semibold text-white">Try everything free for {trialDays} days</p>
                  <p className="text-sm text-slate-400">No card needed — nothing renews. Choose a plan only if you want to keep going.</p>
                </div>
                <Link href="/signup" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 hover:bg-blue-400">Start free trial <ArrowRight className="h-4 w-4" /></Link>
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {sorted.map(t => {
              const p = priceLabel(t); const c = cta(t); const life = t.key === 'LIFETIME'; const pro = t.key === 'PRO';
              return (
                <div key={t.key} className={`relative flex flex-col rounded-2xl p-6 shadow-lg shadow-black/20 ${life ? 'ring-1 bg-gradient-to-b from-amber-400/10 to-white/[0.01] ring-amber-400/30' : pro ? 'ring-2 bg-gradient-to-b from-blue-500/10 to-white/[0.01] ring-blue-400/60' : 'ring-1 bg-gradient-to-b from-white/[0.06] to-white/[0.01] ring-white/10'}`}>
                  {pro && <span className="absolute -top-3 left-6 rounded-full bg-blue-500 px-2.5 py-0.5 text-xs font-bold text-white">Most popular</span>}
                  {life && <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-slate-900"><Crown className="h-3 w-3" /> Founding offer</span>}
                  <h2 className="font-display text-lg font-semibold text-white">{t.name}</h2>
                  <p className="mt-1 text-sm text-slate-400">{blurbs[t.key].tagline}</p>
                  <p className="mt-5 font-display text-3xl font-extrabold text-white">{p.main}<span className="text-sm font-normal text-slate-400">{p.sub}</span></p>
                  {pro && <p className="mt-2 text-xs font-medium text-blue-300">About the cost of one hour with a freelancer — for a team that works every day.</p>}
                  {life && (
                    <p className="mt-2 text-xs font-medium text-amber-300">
                      {founding.soldOut ? 'All founding places have been taken' : founding.left != null ? `${founding.left} of ${founding.limit} founding places left` : 'Limited founding places'}
                    </p>
                  )}
                  {t.description && t.key !== 'TRIAL' && <p className="mt-3 text-sm text-slate-400">{t.description}</p>}
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-300">
                    {(t.key === 'TRIAL' ? [t.description, ...blurbs.TRIAL.points] : blurbs[t.key].points).map(pt => (
                      <li key={pt} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />{pt}</li>
                    ))}
                  </ul>
                  {c ? (
                    <Link href={c.href} className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${life ? 'bg-amber-400 text-slate-900 hover:bg-amber-300' : 'bg-blue-500 text-white hover:bg-blue-400'}`}>{c.label} <ArrowRight className="h-4 w-4" /></Link>
                  ) : (
                    <span className="mt-6 inline-flex items-center justify-center rounded-xl bg-white/5 px-4 py-3 text-sm font-medium text-slate-400 ring-1 ring-white/10">{life && founding.soldOut ? 'Sold out' : 'Opening soon'}</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section id="compare-plans" className="scroll-mt-20 bg-[#08101F] py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="font-display text-3xl font-bold text-white">Compare the four memberships</h2>
            <p className="mt-3 max-w-2xl text-slate-400">The software is the same on every plan. The differences are how you pay, how long access lasts and what happens if you change your mind.</p>
            <div className="mt-10 overflow-x-auto rounded-2xl ring-1 ring-white/10">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-white/[0.04] text-white">
                  <tr>
                    <th className="sticky left-0 bg-[#0c1526] px-4 py-3 text-left font-semibold">&nbsp;</th>
                    {sorted.map(t => <th key={t.key} className="px-4 py-3 text-center font-semibold">{t.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.label} className={i % 2 ? 'bg-white/[0.02]' : ''}>
                      <th scope="row" className="sticky left-0 bg-[#08101F] px-4 py-3 text-left font-medium text-slate-300">{r.label}</th>
                      {sorted.map(t => <td key={t.key} className="px-4 py-3 text-center text-slate-400">{cell(r.v[t.key])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="usage" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-4xl px-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">AI usage and credits</p>
            <h2 className="mt-3 font-display text-3xl font-bold text-white">Exactly how AI usage is charged</h2>
            <div className="mt-8 space-y-6 text-[15px] leading-relaxed text-slate-300">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">1. Your plan covers the built-in models</h3>
                <p className="mt-2">There are no credit packs to buy. Your trial or plan includes use of the built-in AI models, within the budget caps described below. You are never charged extra by AI Command Hub for going over a cap — the agents simply pause.</p>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">2. Every call is measured in tokens</h3>
                <p className="mt-2">Each time an agent thinks — a task, a loop run, a chat reply or an Overseer review — the words sent and received are counted in tokens (roughly ¾ of a word each). Every call is recorded on your Usage page with the agent, the model, the tokens and an estimated cost in pounds, using these rates per million tokens:</p>
                <div className="mt-4 overflow-x-auto rounded-xl ring-1 ring-white/10">
                  <table className="w-full text-sm">
                    <thead className="bg-white/[0.04] text-white"><tr><th className="px-4 py-2.5 text-left">Agent model setting</th><th className="px-4 py-2.5 text-left">Model</th><th className="px-4 py-2.5 text-right">Estimated cost per 1M tokens</th></tr></thead>
                    <tbody>
                      {info.rates.map(r => (
                        <tr key={r.tier} className="border-t border-white/5"><td className="px-4 py-2.5">{r.tier === 'CHEAP' ? 'Cheap' : r.tier === 'STANDARD' ? 'Standard' : 'Strong'}</td><td className="px-4 py-2.5 font-mono text-xs text-slate-400">{r.model}</td><td className="px-4 py-2.5 text-right">{money(r.perMillion)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-sm text-slate-500">These figures are estimates used for budgeting and tracking. They are not added to your bill.</p>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">3. Budget caps stop runaway spending</h3>
                <p className="mt-2">Before every call the app checks your caps. By default the overall caps are {money(info.dailyCap)} a day and {money(info.monthlyCap)} a month of estimated usage, and you can also set a cap for each agent and each loop. When a cap is reached the work pauses and you are told — nothing carries on in the background.</p>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">4. Your own OpenRouter models are billed by OpenRouter</h3>
                <p className="mt-2">If you connect your own OpenRouter key and assign one of its models to an agent, those calls are charged by OpenRouter directly to your OpenRouter account at their published prices. AI Command Hub adds no mark-up and takes no payment for them. If OpenRouter refuses a call because of rate limits or credit, the agent falls back to your chosen fallback model so the work can finish.</p>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">5. Built-in tools cost nothing extra</h3>
                <p className="mt-2">Web browsing and the sandboxed terminal have no separate charge. Only the AI tokens used to read and think about the results count towards your usage.</p>
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-white">6. Real-world spending always needs your approval</h3>
                <p className="mt-2">Agents can never spend your money. Ads, purchases, contracts and anything else involving payment wait behind a hard approval gate until you say yes.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#08101F] py-16">
          <div className="mx-auto max-w-4xl px-5">
            <h2 className="font-display text-2xl font-bold text-white">Good to know</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {faqs.map(([q, a]) => (
                <div key={q} className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/5">
                  <h3 className="font-semibold text-white">{q}</h3>
                  <p className="mt-2 text-sm text-slate-400">{a}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 text-sm text-slate-400">Payments are processed securely by Stripe — we never see or store your full card details. Your business memory and workspace stay private to your account.</p>
            <p className="mt-3 text-sm text-slate-500">
              Read our {policyLinks.map((p, i) => (<span key={p.href}>{i > 0 && (i === policyLinks.length - 1 ? ' and ' : ', ')}<Link href={p.href} className="text-blue-400 hover:text-blue-300">{p.label.toLowerCase()} policy</Link></span>))}.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
