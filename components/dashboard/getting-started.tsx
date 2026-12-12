'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, MessageSquare, Bot, Shield, Crosshair, Workflow, Newspaper, Wallet, ArrowLeft, ArrowRight, Compass, Rocket } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const STEPS = [
  { icon: Rocket, title: 'Welcome to your AI Command Centre', text: 'This quick guide shows you how to get going in a few minutes. You can skip it now and reopen it any time from the Guide button at the top of the screen.', tip: 'Nothing that spends money or contacts people ever happens without your approval.' },
  { icon: Briefcase, title: 'Step 1 — Tell us about your business', text: 'Open Business and fill in what you do, who your customers are and the goal you want to reach (for example “10 paying clients in 3 months”). Every agent reads this, so the better it is, the better their work.', href: '/dashboard/business', cta: 'Open Business' },
  { icon: MessageSquare, title: 'Step 2 — Talk to the Overseer', text: 'Go to Chat and tell the Overseer what you want done, in plain English. It breaks your goal into tasks, picks the right specialist agents and starts the work.', href: '/dashboard/chat', cta: 'Open Chat', tip: 'Try: “Research my top 3 competitors and suggest a better offer.”' },
  { icon: Bot, title: 'Step 3 — Meet your agents', text: 'Agents shows your team of specialists — strategist, researchers, copywriter, sales and more. You can change each one’s instructions and model, but the defaults work fine to start.', href: '/dashboard/agents', cta: 'Open Agents' },
  { icon: Shield, title: 'Step 4 — Approve what matters', text: 'When an agent wants to spend money, sign something, publish or email customers, it stops and asks you. A red number on Approvals means something is waiting — read it, then approve or reject.', href: '/dashboard/approvals', cta: 'Open Approvals' },
  { icon: Crosshair, title: 'Step 5 — Find customers and email them', text: 'Prospect Finder searches for businesses that publish their email on their own website. Choose your areas and audience, then let the AI write a personal email for each contact. Every email waits in Approvals before anything is sent.', href: '/dashboard/prospects', cta: 'Open Prospect Finder' },
  { icon: Workflow, title: 'Step 6 — Put repeat jobs on autopilot', text: 'In Automations, describe a job you want done regularly (e.g. “every Monday find new leads and draft emails”). The AI builds the steps; you run it by hand or on a schedule and watch each step live.', href: '/dashboard/automations', cta: 'Open Automations' },
  { icon: Newspaper, title: 'Step 7 — Read your briefing', text: 'Overseer Briefing sums up what has happened, what you need to know and what you need to do. Live Work shows what is running right now.', href: '/dashboard/briefing', cta: 'Open Briefing' },
  { icon: Wallet, title: 'Step 8 — Keep costs in check', text: 'Set spending limits in Budget Caps and see what you have used in Usage. Agents pause when they reach a cap, so there are no surprise bills.', href: '/dashboard/budget', cta: 'Open Budget Caps', tip: 'That’s it — you’re ready. Reopen this guide any time from the Guide button.' },
];

export function GettingStarted({ userId }: { userId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const key = `acc-guide-done:${userId ?? 'anon'}`;

  useEffect(() => {
    try { if (!localStorage.getItem(key)) setOpen(true); } catch (e) { console.error(e); }
    const reopen = () => { setI(0); setOpen(true); };
    window.addEventListener('open-getting-started', reopen);
    return () => window.removeEventListener('open-getting-started', reopen);
  }, [key]);

  const close = () => { try { localStorage.setItem(key, '1'); } catch (e) { console.error(e); } setOpen(false); };
  const s = STEPS[i];
  const last = i === STEPS.length - 1;

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) close(); }}>
      <DialogContent className="max-w-lg">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"><s.icon className="h-5 w-5" /></span>
          <DialogTitle className="font-display text-lg leading-snug">{s.title}</DialogTitle>
        </div>
        <DialogDescription className="text-[15px] leading-relaxed text-muted-foreground">{s.text}</DialogDescription>
        {s.tip && <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{s.tip}</p>}
        {s.href && (
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => { close(); router.push(s.href!); }}>{s.cta} <ArrowRight className="ml-1 h-4 w-4" /></Button>
        )}
        <div className="flex items-center justify-center gap-1.5 pt-1" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((_, n) => (
            <button key={n} onClick={() => setI(n)} aria-label={`Go to step ${n + 1}`} className={`h-2 rounded-full transition-all ${n === i ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/30 hover:bg-muted-foreground/60'}`} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={close}>Skip guide</Button>
          <div className="flex gap-2">
            {i > 0 && <Button variant="outline" size="sm" onClick={() => setI(i - 1)}><ArrowLeft className="mr-1 h-4 w-4" />Back</Button>}
            <Button size="sm" onClick={() => (last ? close() : setI(i + 1))}>{last ? 'Finish' : i === 0 ? 'Show me' : 'Next'}{!last && <ArrowRight className="ml-1 h-4 w-4" />}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function GuideButton() {
  return (
    <button onClick={() => window.dispatchEvent(new Event('open-getting-started'))} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Open the getting started guide">
      <Compass className="h-3.5 w-3.5" />Guide
    </button>
  );
}
