'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, ListTodo, RefreshCw, Newspaper, X, CheckCircle2, XCircle, Loader2, Maximize2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

type Job = { id: string; kind: string; title: string; agentName: string; status: string; output: string; createdAt: string; updatedAt: string };

const KIND_ICON: Record<string, any> = { task: ListTodo, loop: RefreshCw, overseer: Newspaper };
const KIND_LABEL: Record<string, string> = { task: 'Task', loop: 'Loop', overseer: 'Overseer' };

function timeAgo(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

/** Polls /api/live. Fast while anything is running or the view is visible. */
export function useLiveJobs(active: boolean) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(0);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      let r = running;
      try {
        const res = await fetch('/api/live', { cache: 'no-store' });
        if (res.ok) { const d = await res.json(); setJobs(d.jobs ?? []); setRunning(d.running ?? 0); r = d.running ?? 0; }
      } catch (e) { console.error('live poll failed', e); }
      if (!stop) timer = setTimeout(tick, active || r > 0 ? 1500 : 6000);
    };
    tick();
    const kick = () => { clearTimeout(timer); tick(); };
    window.addEventListener('live-work-changed', kick);
    return () => { stop = true; clearTimeout(timer); window.removeEventListener('live-work-changed', kick); };
  }, [active]);
  return { jobs, running };
}

function StatusPill({ status }: { status: string }) {
  if (status === 'RUNNING') return <span className="flex items-center gap-1 text-[11px] font-semibold text-primary"><Loader2 className="h-3 w-3 animate-spin" />Working</span>;
  if (status === 'DONE') return <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-500"><CheckCircle2 className="h-3 w-3" />Done</span>;
  return <span className="flex items-center gap-1 text-[11px] font-semibold text-red-500"><XCircle className="h-3 w-3" />Stopped</span>;
}

export function LiveWorkView({ jobs, compact = false }: { jobs: Job[]; compact?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const outRef = useRef<HTMLPreElement>(null);
  const [stick, setStick] = useState(true);
  const job = jobs.find(j => j.id === selected) ?? jobs.find(j => j.status === 'RUNNING') ?? jobs[0];

  useEffect(() => {
    const el = outRef.current;
    if (el && stick) el.scrollTop = el.scrollHeight;
  }, [job?.output, job?.id, stick]);

  if (!jobs.length) {
    return <div className="rounded-xl bg-card p-8 text-center text-sm text-muted-foreground shadow-sm">Nothing has run yet. When you run a task, a loop or the Overseer briefing, the work appears here as it is written.</div>;
  }

  return (
    <div className={cn('grid gap-3', compact ? 'grid-rows-[auto_1fr] h-full' : 'md:grid-cols-[280px_1fr]')}>
      <div className={cn('space-y-1.5 overflow-y-auto', compact ? 'max-h-44' : 'md:max-h-[70vh]')}>
        {jobs.map(j => {
          const Icon = KIND_ICON[j.kind] ?? Activity;
          const on = job?.id === j.id;
          return (
            <button key={j.id} onClick={() => { setSelected(j.id); setStick(true); }}
              className={cn('w-full text-left rounded-lg px-3 py-2 transition-colors', on ? 'bg-primary/10 ring-1 ring-primary/40' : 'bg-card hover:bg-accent')}>
              <div className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{KIND_LABEL[j.kind] ?? j.kind}</span>
                <span className="ml-auto"><StatusPill status={j.status} /></span>
              </div>
              <div className="mt-1 text-sm font-medium truncate">{j.title}</div>
              <div className="text-[11px] text-muted-foreground truncate">{j.agentName || '—'} · {timeAgo(j.updatedAt)}</div>
            </button>
          );
        })}
      </div>
      {job && (
        <div className={cn('flex flex-col min-h-0 rounded-xl overflow-hidden bg-[#060B18] ring-1 ring-white/10', !compact && 'h-[65vh]')}>
          <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10 text-xs text-slate-300">
            <span className="flex gap-1"><i className="h-2.5 w-2.5 rounded-full bg-red-500/80" /><i className="h-2.5 w-2.5 rounded-full bg-amber-400/80" /><i className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" /></span>
            <span className="truncate font-mono">{job.agentName ? `${job.agentName} — ` : ''}{job.title}</span>
            <span className="ml-auto"><StatusPill status={job.status} /></span>
          </div>
          <pre ref={outRef} onScroll={e => { const el = e.currentTarget; setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}
            className="flex-1 min-h-0 overflow-auto p-3 font-mono text-[12px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
            {job.output || (job.status === 'RUNNING' ? 'Starting up… waiting for the first words from the model.' : 'No output was recorded.')}
            {job.status === 'RUNNING' && <span className="inline-block w-2 h-4 align-middle bg-primary animate-pulse ml-0.5" />}
          </pre>
        </div>
      )}
    </div>
  );
}

/** Header badge plus slide-out panel, shown on every dashboard page. */
export function LiveWorkDock() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { jobs, running } = useLiveJobs(open);
  const prev = useRef(0);
  const [flash, setFlash] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (running > prev.current) {
      const j = jobs.find(x => x.status === 'RUNNING');
      if (j) { setFlash(`${j.agentName || KIND_LABEL[j.kind] || 'Agent'} started: ${j.title}`); setTimeout(() => setFlash(null), 5000); }
    }
    prev.current = running;
  }, [running, jobs]);

  return (
    <>
      <button onClick={() => setOpen(o => !o)} aria-label="Live work"
        className={cn('flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors',
          running > 0 ? 'bg-primary/15 text-primary border-primary/40' : 'text-muted-foreground border-border hover:bg-accent')}>
        <span className="relative flex h-2.5 w-2.5">
          {running > 0 && <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />}
          <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', running > 0 ? 'bg-primary' : 'bg-muted-foreground/50')} />
        </span>
        {running > 0 ? `${running} working` : 'Live work'}
      </button>
      {mounted && createPortal(<>
      {flash && !open && (
        <button onClick={() => { setOpen(true); setFlash(null); }} className="fixed bottom-4 right-4 z-[60] max-w-sm flex items-center gap-2 rounded-xl bg-card px-4 py-3 text-sm shadow-lg ring-1 ring-primary/40">
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" /><span className="truncate">{flash}</span>
        </button>
      )}
      {open && <div className="fixed inset-0 z-[55] bg-black/40" onClick={() => setOpen(false)} />}
      <aside className={cn('fixed inset-y-0 right-0 z-[56] w-full sm:w-[560px] bg-background shadow-2xl flex flex-col transition-transform duration-200',
        open ? 'translate-x-0' : 'translate-x-full pointer-events-none')}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <Activity className="h-4 w-4 text-primary" />
          <span className="font-display font-semibold text-sm">Live work</span>
          <span className="text-xs text-muted-foreground">{running > 0 ? `${running} running now` : 'Nothing running'}</span>
          <button className="ml-auto p-1 rounded hover:bg-accent" title="Open full screen" onClick={() => { setOpen(false); router.push('/dashboard/live'); }}><Maximize2 className="h-4 w-4" /></button>
          <button className="p-1 rounded hover:bg-accent" onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 p-3">{open && <LiveWorkView jobs={jobs} compact />}</div>
      </aside>
      </>, document.body)}
    </>
  );
}

export function LiveWorkPage() {
  const { jobs, running } = useLiveJobs(true);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold flex items-center gap-2"><Activity className="h-6 w-6 text-primary" />Live Work</h1>
        <p className="text-sm text-muted-foreground mt-1">{running > 0 ? `${running} job${running === 1 ? '' : 's'} running. Output streams in as the agents write it.` : 'Watch tasks, loops and Overseer reviews as the agents write them.'}</p>
      </div>
      <LiveWorkView jobs={jobs} />
    </div>
  );
}
