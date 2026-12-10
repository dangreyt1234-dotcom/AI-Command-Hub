import Link from 'next/link';
import { Check, Minus, X, ArrowRight } from 'lucide-react';
import { Logo } from './logo';
import { vsPages } from '@/lib/vs';

type Mark = 'yes' | 'part' | 'no';

export const compareColumns = [
  { name: 'AI Command Hub', sub: 'This product' },
  { name: 'Chat assistants', sub: 'e.g. ChatGPT, Claude, Gemini' },
  { name: 'Automation tools', sub: 'e.g. Zapier, Make' },
  { name: 'DIY agent frameworks', sub: 'e.g. CrewAI, AutoGPT' },
];

export const compareRows: { label: string; marks: [Mark, Mark, Mark, Mark] }[] = [
  { label: 'A team of specialist agents working together', marks: ['yes', 'part', 'no', 'yes'] },
  { label: 'An Overseer that plans, prioritises and runs the work for you', marks: ['yes', 'part', 'no', 'part'] },
  { label: 'Hard approval gates for money, contracts, publishing and customer contact', marks: ['yes', 'part', 'part', 'no'] },
  { label: 'Shared Blackboard so agents build on each other’s work', marks: ['yes', 'no', 'no', 'part'] },
  { label: 'Long-term, searchable business memory', marks: ['yes', 'part', 'no', 'part'] },
  { label: 'Choose any model per agent and switch to cheaper ones', marks: ['yes', 'no', 'part', 'yes'] },
  { label: 'Budget caps per agent and per loop, tracked in £', marks: ['yes', 'no', 'part', 'no'] },
  { label: 'Repeating review and research loops', marks: ['yes', 'part', 'yes', 'part'] },
  { label: 'Plain-English daily briefing of what’s done and what needs you', marks: ['yes', 'no', 'no', 'no'] },
  { label: 'No code or workflow building required', marks: ['yes', 'yes', 'part', 'no'] },
];

function Cell({ m, highlight }: { m: Mark; highlight?: boolean }) {
  if (m === 'yes') return <Check className={`mx-auto h-5 w-5 ${highlight ? 'text-blue-300' : 'text-emerald-400'}`} aria-label="Yes" />;
  if (m === 'part') return <Minus className="mx-auto h-5 w-5 text-amber-400" aria-label="Partly" />;
  return <X className="mx-auto h-5 w-5 text-slate-600" aria-label="No" />;
}

const reasons = [
  { title: 'Chat assistants answer. This gets things done.', text: 'A chatbot waits for your next prompt. The Overseer keeps working through the plan, hands tasks to the right specialist and tells you what happened.' },
  { title: 'Automation tools need you to build every flow.', text: 'Zaps and scenarios do exactly what you wire up. Here you describe the goal and the agents decide the steps, so you’re not stuck drawing diagrams.' },
  { title: 'Agent frameworks need a developer.', text: 'Frameworks are powerful but you write the code, host it and build your own safety rails. AI Command Hub ships with the team, the memory, the gates and the budgets ready to go.' },
];

export function Comparison() {
  return (
    <section id="compare" className="scroll-mt-20 py-28">
      <div className="mx-auto max-w-6xl px-5">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-400">Why it works better</p>
        <h2 className="mt-3 max-w-3xl font-display text-3xl font-bold text-white sm:text-4xl">Other AI tools give you a helper. This gives you a managed team.</h2>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {reasons.map(r => (
            <div key={r.title} className="rounded-2xl bg-white/[0.03] p-6 ring-1 ring-white/5">
              <h3 className="font-display text-lg font-semibold text-white">{r.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-400">{r.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-slate-400">
          Not for you if you want to build and wire your own agent framework — that’s CrewAI and AutoGPT territory. This is for running the business.
        </p>

        <div className="mt-14 overflow-x-auto rounded-2xl bg-white/[0.02] shadow-2xl shadow-black/30 ring-1 ring-white/10">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr>
                <th className="p-5 text-left font-medium text-slate-400">What you get out of the box</th>
                {compareColumns.map((c, i) => (
                  <th key={c.name} className={`p-5 text-center align-bottom ${i === 0 ? 'bg-blue-500/10' : ''}`}>
                    <span className={`block font-display font-semibold ${i === 0 ? 'text-blue-300' : 'text-white'}`}>{c.name}</span>
                    <span className="mt-1 block text-xs font-normal text-slate-500">{c.sub}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {compareRows.map((r, ri) => (
                <tr key={r.label} className={ri % 2 ? '' : 'bg-white/[0.02]'}>
                  <td className="p-4 pl-5 text-slate-300">{r.label}</td>
                  {r.marks.map((m, i) => (
                    <td key={i} className={`p-4 ${i === 0 ? 'bg-blue-500/10' : ''}`}><Cell m={m} highlight={i === 0} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-400" /> Included</span>
          <span className="flex items-center gap-1.5"><Minus className="h-3.5 w-3.5 text-amber-400" /> Partly, or needs extra set-up</span>
          <span className="flex items-center gap-1.5"><X className="h-3.5 w-3.5 text-slate-600" /> Not included</span>
          <span>Based on typical out-of-the-box use. Other products change over time.</span>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {vsPages.map(v => <Link key={v.slug} href={`/vs/${v.slug}`} className="font-semibold text-blue-400 hover:text-blue-300">{v.title} →</Link>)}
        </div>
      </div>
    </section>
  );
}

export function FinalCta({ href, label }: { href: string; label: string }) {
  return (
    <section className="px-5 pb-28">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 to-blue-900 px-8 py-16 text-center shadow-2xl shadow-blue-900/40">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_55%)]" aria-hidden="true" />
        <h2 className="relative font-display text-3xl font-extrabold text-white sm:text-4xl">Your AI team is ready when you are.</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-blue-100">Set the goal, let the Overseer run it, and keep the final say on everything that matters.</p>
        <Link href={href} className="relative mt-9 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 font-semibold text-blue-700 shadow-lg hover:bg-blue-50">
          {label} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

export function Footer({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="bg-[#040812] py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-5 sm:flex-row">
        <Logo />
        <div className="flex items-center gap-6 text-sm text-slate-400">
          <a href="#features" className="hover:text-white">Features</a>
          <a href="#compare" className="hover:text-white">Compare</a>
          {signedIn ? <Link href="/dashboard" className="hover:text-white">Dashboard</Link> : <Link href="/login" className="hover:text-white">Sign in</Link>}
        </div>
        <p className="text-xs text-slate-600">© 2026 AI Command Hub</p>
      </div>
    </footer>
  );
}
