'use client';
import { Fragment, useState } from 'react';
import { Globe, Plug, Brain, Users, GitBranch, Variable, Mail, Timer, Zap, Check, X, AlertTriangle, Loader2, Circle } from 'lucide-react';

export type FlowStep = { type: string; name?: string };
export type FlowLog = { index: number; name: string; type: string; status: string; ms?: number; summary?: string; output?: string; error?: string };

const ICONS: Record<string, any> = { http: Globe, app: Plug, ai: Brain, agent_task: Users, condition: GitBranch, set: Variable, email_draft: Mail, delay: Timer };

type State = 'ok' | 'error' | 'warn' | 'running' | 'pending';
const STYLE: Record<State, string> = {
  ok: 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  error: 'border-red-500 bg-red-500/15 text-red-600 dark:text-red-400',
  warn: 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400',
  running: 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400 animate-pulse',
  pending: 'border-muted-foreground/30 bg-muted text-muted-foreground',
};
const LINE: Record<State, string> = { ok: 'bg-emerald-500', error: 'bg-red-500', warn: 'bg-amber-500', running: 'bg-sky-500', pending: 'bg-muted-foreground/30' };
const BADGE: Record<State, any> = { ok: Check, error: X, warn: AlertTriangle, running: Loader2, pending: Circle };

function stateOf(i: number, log: FlowLog[], currentStep: number | null | undefined, status?: string): State {
  const l = log.find(x => x.index === i);
  if (status === 'RUNNING' && currentStep === i) return 'running';
  if (l) return l.status === 'ok' ? 'ok' : l.status === 'skipped' ? 'pending' : l.status === 'error' ? 'error' : l.status === 'running' ? (status === 'RUNNING' ? 'running' : 'warn') : 'warn';
  // Steps never reached because the run stopped, failed or is waiting for approval.
  if (status && ['STOPPED', 'NEEDS_APPROVAL', 'HALTED'].includes(status)) return 'warn';
  return 'pending';
}

export function FlowDiagram({ steps, log = [], currentStep, status, trigger = 'MANUAL', compact = false }: { steps: FlowStep[]; log?: FlowLog[] | null; currentStep?: number | null; status?: string | null; trigger?: string; compact?: boolean }) {
  const [sel, setSel] = useState<number | null>(null);
  const lg = Array.isArray(log) ? log : [];
  const st = status ?? undefined;
  const triggerState: State = !st ? 'pending' : st === 'NEEDS_APPROVAL' ? 'warn' : st === 'FAILED' && !lg.length ? 'error' : 'ok';
  const size = compact ? 'h-7 w-7' : 'h-11 w-11';
  const icon = compact ? 'h-3.5 w-3.5' : 'h-5 w-5';
  const chosen = sel !== null ? lg.find(x => x.index === sel) : undefined;

  const Node = ({ i, state, Icon, label }: { i: number | null; state: State; Icon: any; label: string }) => {
    const B = BADGE[state];
    return (
      <button type="button" title={label} onClick={() => i !== null && setSel(sel === i ? null : i)} className={`flex flex-col items-center gap-1 ${compact ? 'w-8' : 'w-16'} shrink-0`}>
        <span className={`relative flex ${size} items-center justify-center rounded-full border-2 ${STYLE[state]} ${sel === i && i !== null ? 'ring-2 ring-offset-2 ring-violet-500 ring-offset-background' : ''}`}>
          <Icon className={icon} />
          {!compact && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-background"><B className={`h-3 w-3 ${state === 'running' ? 'animate-spin' : ''}`} /></span>}
        </span>
        {!compact && <span className="w-full truncate text-center text-[10px] leading-tight text-muted-foreground">{label}</span>}
      </button>
    );
  };

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap items-center ${compact ? 'gap-y-1' : 'gap-y-4'}`}>
        <Node i={null} state={triggerState} Icon={Zap} label={`Trigger: ${trigger.toLowerCase()}`} />
        {steps.map((s, i) => {
          const state = stateOf(i, lg, currentStep, st);
          const Icon = ICONS[s.type] ?? Circle;
          return (
            <Fragment key={i}>
              <span className={`${compact ? 'w-2' : 'w-5'} h-0.5 shrink-0 ${LINE[state]}`} />
              <Node i={i} state={state} Icon={Icon} label={`${i + 1}. ${s.name || s.type}`} />
            </Fragment>
          );
        })}
      </div>
      {!compact && sel !== null && <div className="rounded-md bg-muted/50 p-2 text-xs space-y-1">
        <p className="font-medium">{sel + 1}. {steps[sel]?.name || steps[sel]?.type} <span className="text-muted-foreground">({steps[sel]?.type}{chosen?.ms ? `, ${chosen.ms} ms` : ''})</span></p>
        <p className="text-muted-foreground">{chosen ? chosen.summary : 'Not reached in this run.'}</p>
        {chosen?.output && <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-[11px]">{String(chosen.output)}</pre>}
      </div>}
      {!compact && <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />OK</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-500" />Failed</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Needs a change / stopped / waiting</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" />Running now</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" />Not run yet</span>
      </div>}
    </div>
  );
}
