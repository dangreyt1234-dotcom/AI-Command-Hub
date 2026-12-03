import Link from 'next/link';
import {
  Crown, Users, Repeat, ShieldCheck, StickyNote, Brain, Cpu, PiggyBank, Newspaper, ArrowRight,
  Target, Rocket, CheckCircle2, Search, PenLine, LineChart, Megaphone, Code2, Scale,
} from 'lucide-react';
import { Logo } from './logo';
import { Comparison, FinalCta, Footer } from './compare';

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
    <div className="relative mx-auto w-full max-w-xl">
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

export function Landing({ signedIn }: { signedIn: boolean }) {
  const primary = signedIn ? { href: '/dashboard', label: 'Open your command centre' } : { href: '/signup', label: 'Start free' };
  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <header className="sticky top-0 z-40 bg-[#060B18]/80 backdrop-blur-md">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" aria-label="AI Command Hub home"><Logo /></Link>
          <div className="hidden items-center gap-8 text-sm text-slate-400 md:flex">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#compare" className="hover:text-white">Compare</a>
          </div>
          <div className="flex items-center gap-2">
            {!signedIn && <Link href="/login" className="rounded-lg px-3 py-2 text-sm text-slate-300 hover:text-white">Sign in</Link>}
            <Link href={primary.href} className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-400">
              {signedIn ? 'Dashboard' : 'Start free'}
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.18),transparent_60%)]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-24 pt-16 lg:grid-cols-2 lg:pt-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300 ring-1 ring-blue-400/20">
                1 Overseer · 16 specialists · you in control
              </span>
              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Stop prompting one chatbot.{' '}
                <span className="bg-gradient-to-r from-blue-300 to-blue-500 bg-clip-text text-transparent">Command a whole AI team.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-400">
                AI Command Hub is the control room for your AI workforce. Give it a goal and an Overseer plans the work, hands it to specialist agents, runs it and reports back. You steer, and nothing that costs money or reaches customers happens without your approval.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href={primary.href} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 font-semibold text-white shadow-xl shadow-blue-500/30 hover:bg-blue-400">
                  {primary.label} <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#compare" className="inline-flex items-center justify-center rounded-xl bg-white/5 px-6 py-3.5 font-semibold text-white ring-1 ring-white/10 hover:bg-white/10">
                  See how it compares
                </a>
              </div>
              <p className="mt-5 text-sm text-slate-500">No code. No credit card to sign up.</p>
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

        <section className="bg-[#08101F] py-24">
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

        <Comparison />
        <FinalCta href={primary.href} label={primary.label} />
      </main>
      <Footer signedIn={signedIn} />
    </div>
  );
}
