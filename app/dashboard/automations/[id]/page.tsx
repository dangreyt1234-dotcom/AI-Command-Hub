'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Play, Square, Workflow, Wrench, Send, Sparkles, History, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { FlowDiagram } from '@/components/automations/flow-diagram';

type Run = { id: string; automationId: string; status: string; log?: any[] | null; currentStep?: number | null; error?: string | null; trigger: string; startedAt: string };
const queuedEmails = (r: Run) => (Array.isArray(r.log) ? r.log : []).filter(l => l?.type === 'email_draft' && String(l.summary ?? '').startsWith('Queued')).length;
type Version = { id: string; version: number; name: string; trigger: string; scheduleEvery?: string | null; steps: any; changedBy: string; reason?: string | null; createdAt: string; stepNames: string[] };
type Auto = { id: string; name: string; description?: string | null; trigger: string; steps: any; isActive: boolean; suggested?: boolean; suggestionReason?: string | null; lastStatus?: string | null };

const selectCls = 'flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const tone = (s?: string | null) => s === 'SUCCESS' ? 'text-emerald-500' : s === 'FAILED' ? 'text-red-500' : s === 'RUNNING' ? 'text-sky-500' : s ? 'text-amber-500' : 'text-muted-foreground';
const fmt = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/London' });

export default function AutomationDetailPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const [auto, setAuto] = useState<Auto | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);
  const [view, setView] = useState<Run | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState('');
  const [agentId, setAgentId] = useState('');
  const [advice, setAdvice] = useState('');
  const [fix, setFix] = useState<{ explanation: string; steps: any[] } | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [openV, setOpenV] = useState('');
  const [confirmV, setConfirmV] = useState('');
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (keepView = true) => {
    try {
      const d = await fetch(`/api/automations?id=${encodeURIComponent(id)}`).then(r => r.json());
      if (d.error) { toast.error(d.error); return; }
      setAuto(d.automation); setRuns(d.runs); setAgents(d.agents); setVersions(d.versions ?? []);
      setAgentId(cur => cur || (d.agents.find((a: any) => /engineer|developer|automation|tech/i.test(a.name)) ?? d.agents[0])?.id || '');
      setView(v => (keepView && v ? d.runs.find((r: Run) => r.id === v.id) ?? v : d.runs[0] ?? null));
    } catch (e) { console.error(e); toast.error('Could not load the automation'); }
  }, [id]);
  useEffect(() => { load(false); return () => { if (poll.current) clearInterval(poll.current); }; }, [load]);

  const post = async (body: any, key: string) => {
    setBusy(key);
    try {
      const res = await fetch('/api/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) { toast.error(d.error || 'Something went wrong'); return null; }
      return d;
    } catch (e) { console.error(e); toast.error('Something went wrong'); return null; } finally { setBusy(''); }
  };

  const watch = (runId: string) => {
    if (poll.current) clearInterval(poll.current);
    const tick = async () => {
      try {
        const d = await fetch(`/api/automations?runId=${runId}`).then(r => r.json());
        if (!d.run) return;
        setView(d.run);
        if (d.run.status !== 'RUNNING') {
          if (poll.current) clearInterval(poll.current);
          poll.current = null;
          const q = queuedEmails(d.run);
          if (q) toast.success(`${q} email${q === 1 ? '' : 's'} waiting for your approval in Approvals`);
          if (d.run.status === 'SUCCESS') { if (d.run.error) toast.warning(`Run finished — ${d.run.error}`); else toast.success('Run finished — all steps OK'); }
          else if (d.run.status === 'NEEDS_APPROVAL') toast.message('Waiting for your approval in the Approvals inbox');
          else toast.error(`Run ${d.run.status.toLowerCase()}${d.run.error ? ` — ${d.run.error}` : ''}`);
          load();
        }
      } catch (e) { console.error(e); }
    };
    poll.current = setInterval(tick, 1500);
    tick();
  };

  const run = async () => {
    const d = await post({ action: 'run', id, input, live: true }, 'run');
    if (!d) return;
    setView({ id: d.runId, automationId: id, status: d.status, log: [], currentStep: 0, trigger: 'MANUAL', startedAt: new Date().toISOString() });
    if (d.status === 'RUNNING') watch(d.runId);
    else { if (d.status === 'NEEDS_APPROVAL') toast.message('Waiting for your approval in the Approvals inbox'); load(); }
  };
  const stop = async () => {
    if (!view) return;
    if (await post({ action: 'stop', runId: view.id }, 'stop')) toast.message('Stopping — it halts before the next step');
    if (view.status !== 'RUNNING') load();
  };
  const sendAdvice = async () => {
    const d = await post({ action: 'advise', id, agentId, advice }, 'advise');
    if (d) { toast.success('Sent — the agent has a high-priority task to fix it and will report back'); setAdvice(''); }
  };
  const aiFixNow = async () => {
    const last = view ?? runs[0];
    if (!last) { toast.error('Run it once first so the AI can see what happens'); return; }
    const d = await post({ action: 'aiFix', runId: last.id, advice }, 'fix');
    if (d) setFix(d.fix);
  };
  const applyFix = async () => {
    if (!fix) return;
    if (await post({ action: 'update', id, steps: fix.steps }, 'apply')) { toast.success('Fix applied — run it again to check'); setFix(null); load(); }
  };

  const restore = async (v: Version) => {
    const d = await post({ action: 'restoreVersion', id, versionId: v.id }, `restore-${v.id}`);
    if (d) { toast.success(`Restored version ${v.version}. The setup it replaced is saved in the history too.`); setConfirmV(''); setOpenV(''); load(false); }
  };

  const steps = Array.isArray(auto?.steps) ? auto!.steps : [];
  const live = view?.status === 'RUNNING' || view?.status === 'NEEDS_APPROVAL';

  return (
    <div className="space-y-6 max-w-6xl">
      <Link href="/dashboard/automations" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />All automations</Link>
      <div className="flex items-center gap-3">
        <Workflow className="h-7 w-7 text-violet-500" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate">{auto?.name ?? 'Automation'}</h1>
          <p className="text-sm text-muted-foreground">{auto?.description || 'Watch each step run, stop it, and tell an agent how to fix it.'}</p>
        </div>
      </div>
      {auto?.suggested && <p className="rounded-md bg-violet-500/10 p-3 text-sm"><b>Suggested for your business:</b> {auto.suggestionReason} Accept it on the Automations page to switch it on.</p>}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg">Live run</CardTitle>
          <div className="flex items-center gap-2">
            {view && <span className={`text-sm ${tone(view.status)}`}>{view.status.toLowerCase().replace('_', ' ')}{view.status === 'RUNNING' && typeof view.currentStep === 'number' ? ` — step ${view.currentStep + 1} of ${steps.length}` : ''}</span>}
            <Button size="sm" onClick={run} disabled={busy === 'run' || view?.status === 'RUNNING' || !steps.length}><Play className="h-4 w-4 mr-1" />Run</Button>
            <Button size="sm" variant="destructive" onClick={stop} disabled={!live || busy === 'stop'}><Square className="h-4 w-4 mr-1" />Stop</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input className="h-8 text-xs font-mono" placeholder='Optional: paste emails to contact (e.g. jo@agency.co.uk, sam@studio.co.uk) — or leave empty and press Run' value={input} onChange={e => setInput(e.target.value)} />
          {auto && <FlowDiagram steps={steps} log={view?.log} currentStep={view?.currentStep} status={view?.status} trigger={auto.trigger} />}
          {view?.error && <p className="text-xs text-red-500">{view.error}</p>}
          {view && queuedEmails(view) > 0 && <p className="rounded-md bg-emerald-500/10 p-3 text-sm"><b>{queuedEmails(view)} email{queuedEmails(view) === 1 ? '' : 's'} waiting for your approval.</b> Nothing is sent until you approve. <Link href="/dashboard/approvals" className="underline font-medium">Open Approvals</Link></p>}
          <p className="text-[11px] text-muted-foreground">Press <b>Run</b> to start. Tap a step to see what it did. Stop halts the run before its next step.</p>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Wrench className="h-5 w-5 text-amber-500" />Advise the agent</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">Tell an agent what to change. They get a high-priority task, fix the steps themselves, test it and report back.</p>
            <div className="space-y-1"><Label>Agent</Label>
              <select className={selectCls} value={agentId} onChange={e => setAgentId(e.target.value)}>
                {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Your advice</Label><Textarea rows={4} value={advice} onChange={e => setAdvice(e.target.value)} placeholder="e.g. Step 2 should search Gmail for orders from the last 7 days, not 1, and the summary should list totals in £" /></div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={sendAdvice} disabled={!advice.trim() || !agentId || busy === 'advise'}><Send className="h-4 w-4 mr-1" />{busy === 'advise' ? 'Sending…' : 'Send to agent'}</Button>
              <Button variant="outline" onClick={aiFixNow} disabled={busy === 'fix'}><Sparkles className="h-4 w-4 mr-1" />{busy === 'fix' ? 'Thinking…' : 'Fix now with AI'}</Button>
            </div>
            {fix && <div className="rounded-md bg-muted/50 p-2 space-y-2">
              <p className="text-xs whitespace-pre-wrap">{fix.explanation}</p>
              <FlowDiagram steps={fix.steps} compact />
              <pre className="max-h-48 overflow-auto rounded bg-muted p-2 text-[11px]">{JSON.stringify(fix.steps, null, 2)}</pre>
              <div className="flex gap-2">
                <Button size="sm" onClick={applyFix} disabled={busy === 'apply'}>Apply fix</Button>
                <Button size="sm" variant="ghost" onClick={() => setFix(null)}>Dismiss</Button>
              </div>
            </div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Run history</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {runs.map(r => (
              <button key={r.id} type="button" onClick={() => setView(r)} className={`w-full rounded-md p-2 text-left hover:bg-muted ${view?.id === r.id ? 'bg-muted' : ''}`}>
                <div className="flex items-center justify-between text-sm"><span className={tone(r.status)}>{r.status.toLowerCase().replace('_', ' ')}</span><span className="text-xs text-muted-foreground">{r.trigger.toLowerCase()} · {fmt(r.startedAt)}</span></div>
                <div className="mt-1"><FlowDiagram steps={steps} log={r.log} currentStep={r.currentStep} status={r.status} trigger={auto?.trigger} compact /></div>
              </button>
            ))}
            {!runs.length && <p className="text-sm text-muted-foreground">No runs yet — press Run above.</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><History className="h-5 w-5 text-violet-500" />Version history</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">Every time you or an agent changes this automation, the setup it had before is saved here. Restore any version to put it back — the current setup is saved first, so nothing is lost.</p>
          {versions.map(v => (
            <div key={v.id} className="rounded-md bg-muted/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Version {v.version} · {v.stepNames.length} step{v.stepNames.length === 1 ? '' : 's'} · {v.trigger.toLowerCase()}{v.scheduleEvery ? ` / ${v.scheduleEvery.toLowerCase()}` : ''}</p>
                  <p className="text-xs text-muted-foreground">Saved {fmt(v.createdAt)} before a change by <b>{v.changedBy}</b>{v.reason ? ` — ${v.reason}` : ''}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setOpenV(openV === v.id ? '' : v.id)}>{openV === v.id ? 'Hide' : 'View'}</Button>
                  {confirmV === v.id
                    ? <><Button size="sm" onClick={() => restore(v)} disabled={busy === `restore-${v.id}`}>{busy === `restore-${v.id}` ? 'Restoring…' : 'Yes, restore'}</Button><Button size="sm" variant="ghost" onClick={() => setConfirmV('')}>Cancel</Button></>
                    : <Button size="sm" variant="outline" onClick={() => setConfirmV(v.id)}><RotateCcw className="h-4 w-4 mr-1" />Restore</Button>}
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">{v.stepNames.join(' → ')}</p>
              {openV === v.id && <div className="space-y-2">
                <FlowDiagram steps={Array.isArray(v.steps) ? v.steps : []} trigger={v.trigger} compact />
                <pre className="max-h-64 overflow-auto rounded bg-muted p-2 text-[11px]">{JSON.stringify(v.steps, null, 2)}</pre>
              </div>}
            </div>
          ))}
          {!versions.length && <p className="text-sm text-muted-foreground">No earlier versions yet — the first change from now on will be saved here.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
