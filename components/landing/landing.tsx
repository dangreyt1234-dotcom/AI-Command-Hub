import Link from 'next/link';
import {
  Crown, Users, Repeat, ShieldCheck, StickyNote, Brain, Cpu, PiggyBank, Newspaper, ArrowRight,
  Target, Rocket, CheckCircle2, Search, PenLine, LineChart, Megaphone, Code2, Scale,
  Mail, Workflow, Inbox, Clock, Webhook, Plug, History, MessageSquare,
} from 'lucide-react';
import { Comparison, FinalCta } from './compare';
import { SiteFooter, SiteHeader } from './site-chrome';
import { SubscribeForm } from './subscribe-form';
import { ProofStrip } from './proof';

const orgJsonLd = { '@context': 'https://schema.org', '@type': 'Organization', name: 'AI Command Hub', url: 'https://aicommandhub.site', logo: 'https://aicommandhub.site/logo-mark.svg', founder: { '@type': 'Person', name: 'Dante Graham-Thomas' } };

const features = [
  { icon: Crown, title: 'An Overseer that runs the day', text: 'It reviews every task, loop and note, picks the strategy, creates and prioritises the work, runs it, then briefs you.' },
  { icon: Users, title: '16 specialist agents', text: 'Strategist, researchers, copywriter, financial modeller, legal, marketing, sales, product, engineering, QA, design and more — each fully configurable.' },
  { icon: Repeat, title: 'Loops that keep improving', text: 'Set agents on repeating review and research cycles with a stop condition, a budget cap and a full run history.' },
  { icon: StickyNote, title: 'A shared Blackboard', text: 'Every output is posted where every other agent can read it, so the team builds on each other’s work instead of starting from zero.' },
  { icon: ShieldCheck, title: 'Hard approval gates', text: 'Spending, contracts, company registration, financial decisions, publishing and customer contact always wait for your yes.' },
  { icon: Brain, title: 'Long-term business memory', text: 'Decisions, facts and lessons are saved, searchable and pinnable, so agents remember what your business has already learnt.' },
  { icon: Cpu, title: 'Any model, per agent', text: 'Pick from hundreds of models through OpenRouter and swap any agent to a cheaper one in a click, with automatic fallback.' },
  { icon: PiggyBank, title: 'Cost controls built in', text: 'Budget caps per agent, per loop and overall, with usage tracked in pounds so there are no surprise bills.' },
  { icon: Newspaper, title: 'Plain-English briefings', text: 'What’s happening, what you need to know and what you need to do — nothing more.' },
  { icon: Mail, title: 'Bespoke email outreach', text: 'Find real contacts, then get a tailored email for each one, written from their own website. Nothing is sent until you approve it.' },
  { icon: Workflow, title: 'Automations', text: 'Describe a workflow in plain English and it is built step by step, then runs on a schedule, a webhook or at the press of a button.' },
];

const outreachSteps = [
  { icon: Search, title: '1. Find', text: 'The Prospect Finder searches the areas and audiences you pick — UK, Europe, the US and beyond — and keeps only email addresses that each business publishes on its own website. Nothing is guessed or bought from a list.' },
  { icon: PenLine, title: '2. Write', text: 'For every contact, the AI reads that company’s website and writes a short, personal email that opens with something true about them, in your name, with a simple opt-out line.' },
  { icon: Inbox, title: '3. You approve', text: 'Every email lands in your Approvals inbox first. Read it, edit it, approve it or bin it — nothing goes out without your yes.' },
];

const automationPoints = [
  { icon: MessageSquare, title: 'Build it by describing it', text: 'Type what you want — “every Monday, find 25 new agencies and draft an intro email” — and the AI lays out the steps. You can also build or tweak each step yourself.' },
  { icon: Clock, title: 'Runs when you want', text: 'Run it by hand, on a schedule (hourly, daily or weekly), or when another app calls its webhook.' },
  { icon: Workflow, title: 'Watch it work', text: 'A live flow diagram shows each step turning green, amber or red as it runs, with a clear history of every run and honest reasons when something stops.' },
  { icon: Plug, title: 'Connects to your tools', text: 'Use the apps you’ve already connected, or add any custom API. Your keys stay with you — agents never see them.' },
  { icon: History, title: 'Safe to change', text: 'Every change is saved as a version you can view and restore, and your own automations are locked so agents can only suggest changes.' },
  { icon: Crown, title: 'The Overseer can set it up', text: 'Ask in chat and the Overseer can create an outreach automation or suggest new ones for your business. Anything that spends money or contacts people still waits for you.' },
];

const steps = [
  { icon: Target, title: 'Tell it the goal', text: 'Describe the business or project and what success looks like. “10 paying clients in 3 months” is enough.' },
  { icon: Rocket, title: 'The Overseer takes charge', text: 'It breaks the goal into tasks, hands them to the right specialists, runs them and keeps the loops turning.' },
  { icon: CheckCircle2, title: 'You steer and approve', text: 'Read the briefing, give a nudge in chat, and approve only the moments that involve money, contracts or customers.' },
];

const useCases = [
  { icon: Search, label: 'Market and customer research' },
  { icon: Target, label: 'Business strategy and offers' },
  { icon: LineChart, label: 'Financial models and forecasts' },
  { icon: PenLine, label: 'Copy, content and SEO' },
  { icon: Megaphone, label: 'Marketing and outreach plans' },
  { icon: Code2, label: 'Product specs and software' },
  { icon: Scale, label: 'Legal and compliance checks' },
  { icon: Repeat, label: 'Ongoing reviews and audits' },
];

function HeroMock() {
  const agents = ['Business Strategist', 'Market Researcher', 'Copywriter', 'Financial Modeller'];
  return (
    <div className="relative mx-auto w-full max-w-xl" role="img" aria-label="Sample Overseer briefing: it has decided to validate demand first, created 5 tasks and run 3, and is waiting for your approval of a £40 ad test while four specialist agents show their progress.">
      <div className="absolute -inset-6 rounded-[2rem] bg-blue-500/20 blur-3xl" aria-hidden="true" />
      <div className="relative rounded-2xl bg-slate-900/90 p-5 shadow-2xl shadow-blue-950/60 ring-1 ring-white/10">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-white"><Crown className="h-4 w-4 text-amber-400" /> Overseer briefing</span>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">live</span>
        </div>
        <div className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-slate-300">
          <p><span className="font-semibold text-white">Decided:</span> validate demand first, then price the offer.</p>
          <p><span className="font-semibold text-white">Done:</span> 5 tasks created, 3 run, findings posted to the Blackboard.</p>
          <p><span className="font-semibold text-amber-300">Needs you:</span> approve a £40 ad test.</p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {agents.map((a, i) => (
            <div key={a} className="rounded-xl bg-white/5 p-3 ring-1 ring-white/5">
              <p className="truncate text-xs font-medium text-white">{a}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-600" style={{ width: `${[92, 70, 55, 38][i]}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-500/10 px-3 py-2.5 ring-1 ring-blue-400/20">
          <ShieldCheck className="h-4 w-4 shrink-0 text-blue-300" />
          <span className="text-xs text-blue-100">Spending gate held — waiting for your approval</span>
        </div>
      </div>
    </div>
  );
}

type PublicPlan = { key: string; name: string; description: string; amountPence: number; interval: string | null };
const gbp = (p: number) => `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

function Demo() {
  return (
    <section id="demo" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-6xl px-5">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">See it in action</p>
          <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">A quick tour of the command centre.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-slate-400">Recorded in the real app: the dashboard, a live agent chat, tasks, the Blackboard, approval gates, briefings, the Tool Hub and usage tracking.</p>
        </div>
        <div className="relative mx-auto mt-12 max-w-4xl">
          <div className="absolute -inset-4 rounded-[2rem] bg-blue-500/15 blur-3xl" aria-hidden="true" />
          <video
            className="relative w-full rounded-2xl bg-slate-900 shadow-2xl shadow-blue-950/60 ring-1 ring-white/10"
            controls playsInline preload="metadata" poster="/demo/ach-demo-poster-v1.jpg"
            aria-label="Screen recording of the AI Command Hub dashboard: agent chat, tasks, the Blackboard, approval gates, briefings, the Tool Hub and usage tracking"
          >
            <source src="/demo/ach-demo-v2.mp4" type="video/mp4" />
            Your browser can’t play this video.
          </video>
        </div>
        <p className="mt-8 text-center text-slate-400">
          Want to see finished work? <Link href="/examples" className="font-semibold text-blue-400 hover:text-blue-300">Read real agent outputs →</Link>
        </p>
      </div>
    </section>
  );
}

function Pricing({ plans, signedIn }: { plans: PublicPlan[]; signedIn: boolean }) {
  return (
    <section id="pricing" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-6xl px-5 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Pricing</p>
        <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Try it free. Upgrade when you're ready.</h2>
        <p className="mt-4 text-slate-400"><Link href="/pricing" className="font-semibold text-blue-400 hover:text-blue-300">Compare all plans and see how usage is charged →</Link></p>
        <div className="mx-auto mt-12 grid max-w-4xl gap-5 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          {plans.map(p => (
            <div key={p.key} className={`relative flex flex-col rounded-2xl p-7 text-left shadow-lg shadow-black/20 ring-1 ${p.key === 'LIFETIME' ? 'bg-gradient-to-b from-amber-400/10 to-white/[0.01] ring-amber-400/30' : 'bg-gradient-to-b from-white/[0.06] to-white/[0.01] ring-white/10'}`}>
              {p.key === 'LIFETIME' && <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-slate-900"><Crown className="h-3 w-3" /> Founding offer</span>}
              <h3 className="font-display text-lg font-semibold text-white">{p.name}</h3>
              <p className="mt-3 font-display text-4xl font-extrabold text-white">{gbp(p.amountPence)}<span className="text-base font-normal text-slate-400">{p.interval ? ` / ${p.interval}` : ' one-off'}</span></p>
              {p.key === 'LIFETIME' && <p className="mt-2 text-xs font-medium text-amber-300">Limited founding places</p>}
              {p.description && <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate-400">{p.description}</p>}
              <Link href={signedIn ? '/dashboard/billing' : '/signup'} className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-3 font-semibold text-white hover:bg-blue-400">
                {signedIn ? 'Upgrade' : 'Start your free trial'} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Landing({ signedIn, plans = [] }: { signedIn: boolean; plans?: PublicPlan[] }) {
  const primary = signedIn ? { href: '/dashboard', label: 'Open your command centre' } : { href: '/signup', label: 'Start free trial — No card needed' };
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
      <SiteHeader signedIn={signedIn} />

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.18),transparent_60%)]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-10 sm:pt-16 lg:grid-cols-2 lg:pt-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300 ring-1 ring-blue-400/20">
                1 Overseer · 16 specialists · you in control
              </span>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Stop prompting one chatbot.{' '}
                <span className="bg-gradient-to-r from-blue-300 to-blue-500 bg-clip-text text-transparent">Command a whole AI team.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
                Built for solo founders and small teams who run the whole business themselves: give it a goal and an Overseer plans the work, hands it to specialist agents, runs it and reports back. You steer, and nothing that costs money or reaches customers happens without your approval.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row">
                <Link href={primary.href} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 font-semibold text-white shadow-xl shadow-blue-500/30 hover:bg-blue-400">
                  {primary.label} <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#compare" className="inline-flex items-center justify-center px-4 py-3.5 font-medium text-slate-300 underline-offset-4 hover:text-white hover:underline">
                  See how it compares →
                </a>
              </div>
              <p className="mt-5 text-sm text-slate-500">No code. No credit card needed for your free trial.</p>
            </div>
            <HeroMock />
          </div>
        </section>

        <section id="how" className="scroll-mt-20 bg-[#08101F] py-24">
          <div className="mx-auto max-w-6xl px-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">How it works</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold text-white sm:text-4xl">From goal to finished work in three moves.</h2>
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <div key={s.title} className="rounded-2xl bg-white/[0.03] p-7 ring-1 ring-white/5">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-blue-400">0{i + 1}</span>
                    <s.icon className="h-5 w-5 text-blue-300" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-white">{s.title}</h3>
                  <p className="mt-3 leading-relaxed text-slate-400">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <ProofStrip />

        <section id="features" className="scroll-mt-20 py-28">
          <div className="mx-auto max-w-6xl px-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Everything in one place</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold text-white sm:text-4xl">A full AI company, with you as the chair of the board.</h2>
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(f => (
                <div key={f.title} className="group rounded-2xl bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 shadow-lg shadow-black/20 ring-1 ring-white/5 transition hover:ring-blue-400/30">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300"><f.icon className="h-5 w-5" /></span>
                  <h3 className="mt-5 font-display text-lg font-semibold text-white">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-400">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="emails-automations" className="scroll-mt-20 bg-[#08101F] py-28">
          <div className="mx-auto max-w-6xl px-5">
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Emails and automations</p>
            <h2 className="mt-3 max-w-3xl font-display text-3xl font-bold text-white sm:text-4xl">We don’t just plan the work — we help you reach customers and put the busywork on autopilot.</h2>
            <p className="mt-4 max-w-2xl text-slate-400">AI Command Hub also finds the right people to contact, writes a personal email to each of them, and runs repeatable workflows for you. You stay in control: every email waits for your approval.</p>

            <h3 className="mt-16 flex items-center gap-3 font-display text-2xl font-semibold text-white"><Mail className="h-6 w-6 text-blue-300" /> Bespoke email outreach</h3>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {outreachSteps.map(s => (
                <div key={s.title} className="rounded-2xl bg-white/[0.03] p-6 shadow-lg shadow-black/20 ring-1 ring-white/5">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300"><s.icon className="h-5 w-5" /></span>
                  <h4 className="mt-5 font-display text-lg font-semibold text-white">{s.title}</h4>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-400">{s.text}</p>
                </div>
              ))}
            </div>

            <h3 className="mt-20 flex items-center gap-3 font-display text-2xl font-semibold text-white"><Workflow className="h-6 w-6 text-blue-300" /> Automations</h3>
            <p className="mt-3 max-w-2xl text-slate-400">An automation is a list of steps that runs by itself — fetch some data, ask the AI, check a condition, draft emails, hand a task to an agent. Set it up once and let it repeat.</p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {automationPoints.map(p => (
                <div key={p.title} className="rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/5">
                  <p.icon className="h-5 w-5 text-blue-300" />
                  <h4 className="mt-4 font-display text-base font-semibold text-white">{p.title}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{p.text}</p>
                </div>
              ))}
            </div>

            <div className="mt-12 flex flex-col items-start gap-4 rounded-2xl bg-blue-500/10 p-6 ring-1 ring-blue-400/20 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-3 text-slate-200"><Webhook className="h-5 w-5 shrink-0 text-blue-300" /> Both live inside your Command Centre — find them under Prospect Finder and Automations.</p>
              <Link href={primary.href} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-400">{signedIn ? 'Open your command centre' : 'Get started'} <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </section>

        <section className="py-24">
          <div className="mx-auto max-w-6xl px-5 text-center">
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">Hand off just about any task.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-400">If it can be researched, planned, written, modelled, reviewed or built, there’s an agent for it — and the Overseer to make sure it gets done.</p>
            <div className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-4">
              {useCases.map(u => (
                <div key={u.label} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-4 py-4 text-left ring-1 ring-white/5">
                  <u.icon className="h-5 w-5 shrink-0 text-blue-300" />
                  <span className="text-sm font-medium text-slate-200">{u.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Demo />
        <Comparison />
        {plans.length > 0 ? <Pricing plans={plans} signedIn={signedIn} /> : (
          <section id="pricing" className="scroll-mt-20 py-20 text-center">
            <div className="mx-auto max-w-3xl px-5">
              <h2 className="font-display text-3xl font-bold text-white">Free trial, monthly plans or founding lifetime.</h2>
              <p className="mt-4 text-slate-400">Compare the four memberships and see exactly how AI usage is charged.</p>
              <Link href="/pricing" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white/5 px-6 py-3.5 font-semibold text-white ring-1 ring-white/10 hover:bg-white/10">View pricing <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </section>
        )}
        <SubscribeForm source="landing" />
        <FinalCta href={primary.href} label={primary.label} />
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
