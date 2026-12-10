'use client';
import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Workflow, Plug, Play, Pencil, Trash2, Sparkles, Wrench, Copy, ChevronDown, ChevronRight, Plus, ExternalLink, Lightbulb, Check, X, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';
import { FlowDiagram } from '@/components/automations/flow-diagram';
import { ApiConnections } from '@/components/automations/api-connections';
import { SimpleTabs } from '@/components/ui/simple-tabs';

type Conn = { id: string; name: string; baseUrl: string; authType: string; authKeyName?: string | null; secretLast4?: string | null; hasSecret: boolean; defaultHeaders?: any; notes?: string | null; createdBy: string };
type Auto = { id: string; name: string; description?: string | null; trigger: string; scheduleEvery?: string | null; webhookToken: string; steps: any; isActive: boolean; requireApproval: boolean; lastRunAt?: string | null; lastStatus?: string | null; createdBy: string; suggested?: boolean; suggestionReason?: string | null };
type Run = { id: string; automationId: string; automationName: string; status: string; trigger: string; error?: string | null; log?: any[] | null; currentStep?: number | null; startedAt: string };
type App = { name: string; connected: boolean; actions: string[] };

const selectCls = 'flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const tone = (s?: string | null) => s === 'SUCCESS' ? 'text-emerald-500' : s === 'FAILED' || s === 'REJECTED' ? 'text-red-500' : s === 'NEEDS_APPROVAL' || s === 'STOPPED' || s === 'HALTED' ? 'text-amber-500' : s === 'RUNNING' ? 'text-sky-500' : 'text-muted-foreground';
const EXAMPLE_STEPS = JSON.stringify([
  { type: 'http', name: 'fetch', url: 'https://api.github.com/repos/vercel/next.js', method: 'GET' },
  { type: 'ai', name: 'summary', prompt: 'In two sentences, summarise this repo data: {{steps.fetch.text}}' },
], null, 2);
const blankAuto = { id: '', name: '', description: '', trigger: 'MANUAL', scheduleEvery: 'DAILY', steps: EXAMPLE_STEPS, requireApproval: false };
const fmt = (d?: string | null) => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : 'never';

export default function AutomationsPage() {
  const [data, setData] = useState<{ connections: Conn[]; automations: Auto[]; runs: Run[]; apps?: App[]; maxSteps?: number } | null>(null);
  const [focus, setFocus] = useState('');
  const [tab, setTab] = useState('mine');
  const [auto, setAuto] = useState(blankAuto);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState('');
  const [openRun, setOpenRun] = useState('');
  const [fixes, setFixes] = useState<Record<string, { explanation: string; steps: any[] }>>({});
  const [testInput, setTestInput] = useState<Record<string, string>>({});
  const [origin, setOrigin] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await fetch('/api/automations').then(r => r.json());
      if (d.error) { toast.error(d.error); return; }
      setData(d);
    } catch (e) { console.error(e); toast.error('Could not load automations'); }
  }, []);
  useEffect(() => { setOrigin(window.location.origin); load(); }, [load]);

  const post = async (body: any, key: string) => {
    setBusy(key);
    try {
      const res = await fetch('/api/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) { toast.error(d.error || 'Something went wrong'); return null; }
      return d;
    } catch (e) { console.error(e); toast.error('Something went wrong'); return null; } finally { setBusy(''); }
  };

  const build = async () => {
    const d = await post({ action: 'aiBuild', prompt }, 'build');
    if (!d) return;
    const x = d.draft;
    setAuto({ id: '', name: x.name ?? '', description: x.description ?? '', trigger: x.trigger ?? 'MANUAL', scheduleEvery: x.scheduleEvery && x.scheduleEvery !== 'null' ? x.scheduleEvery : 'DAILY', steps: JSON.stringify(x.steps ?? [], null, 2), requireApproval: false });
    toast.success('Draft ready — check it, then Save');
  };

  const saveAuto = async () => {
    let steps: any;
    try { steps = JSON.parse(auto.steps); } catch { toast.error('Steps must be valid JSON'); return; }
    const d = await post({ action: auto.id ? 'update' : 'create', ...auto, id: auto.id || undefined, steps }, 'auto');
    if (d) { toast.success(auto.id ? 'Automation updated' : 'Automation created'); setAuto(blankAuto); setPrompt(''); setTab('mine'); load(); }
  };
  const editAuto = (a: Auto) => { setAuto({ id: a.id, name: a.name, description: a.description ?? '', trigger: a.trigger, scheduleEvery: a.scheduleEvery ?? 'DAILY', steps: JSON.stringify(a.steps ?? [], null, 2), requireApproval: a.requireApproval }); setTab('build'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const runAuto = async (a: Auto) => {
    const d = await post({ action: 'run', id: a.id, input: testInput[a.id] ?? '' }, `run-${a.id}`);
    if (!d) return;
    if (d.status === 'NEEDS_APPROVAL') toast.message('Waiting for your approval in the Approvals inbox');
    else (d.status === 'SUCCESS' ? toast.success : toast.error)(`${a.name}: ${d.status}${d.error ? ` — ${d.error}` : ''}`);
    setOpenRun(d.runId); load();
  };
  const fix = async (r: Run) => {
    const d = await post({ action: 'aiFix', runId: r.id }, `fix-${r.id}`);
    if (d) setFixes(f => ({ ...f, [r.id]: d.fix }));
  };
  const applyFix = async (r: Run) => {
    const f = fixes[r.id];
    const d = await post({ action: 'update', id: r.automationId, steps: f.steps }, `apply-${r.id}`);
    if (d) { toast.success('Fix applied — run it again to check'); setFixes(x => { const n = { ...x }; delete n[r.id]; return n; }); load(); }
  };
  const suggest = async () => {
    const d = await post({ action: 'suggest', focus }, 'suggest');
    if (!d) return;
    d.names?.length ? toast.success(`${d.names.length} suggestion(s) added below`) : toast.message('No new suggestions this time — try adding a focus');
    load();
  };
  const acceptSug = async (a: Auto) => { if (await post({ action: 'acceptSuggestion', id: a.id }, `acc-${a.id}`)) { toast.success(`${a.name} switched on`); load(); } };
  const dismissSug = async (a: Auto) => { if (await post({ action: 'dismissSuggestion', id: a.id }, `dis-${a.id}`)) { toast.success('Suggestion dismissed'); load(); } };
  const suggestions = data?.automations.filter(a => a.suggested) ?? [];
  const mine = data?.automations.filter(a => !a.suggested) ?? [];
  const latestRun = (id: string) => data?.runs.find(r => r.automationId === id);
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Could not copy'));

  return (
    <div className="space-y-6 max-w-6xl">
      <FadeIn>
        <div className="flex items-center gap-3">
          <Workflow className="h-7 w-7 text-violet-500" />
          <div>
            <h1 className="text-2xl font-bold">Automations</h1>
            <p className="text-sm text-muted-foreground">Connect any app or website, chain steps together like n8n, and let your agents build, run and fix them.</p>
          </div>
        </div>
      </FadeIn>

      <SimpleTabs value={tab} onChange={setTab} tabs={[
        { value: 'mine', label: 'Your automations', count: mine.length },
        { value: 'build', label: auto.id ? 'Edit' : 'Build new' },
        { value: 'suggestions', label: 'Suggestions', count: suggestions.length },
        { value: 'runs', label: 'Recent runs', count: data?.runs.length ?? 0 },
        { value: 'connections', label: 'API connections', count: data?.connections.length ?? 0 },
      ]} />

      {tab === 'build' && <div className="max-w-3xl">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Sparkles className="h-5 w-5 text-violet-500" />{auto.id ? 'Edit automation' : 'Build an automation'}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!auto.id && <div className="space-y-2 rounded-lg bg-muted/50 p-3">
              <Label>Describe it and let AI build it</Label>
              <Textarea rows={3} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="e.g. Every morning, get yesterday's Shopify orders, summarise them, and ask the Sales agent to follow up on any refunds" />
              <Button size="sm" onClick={build} disabled={!prompt.trim() || busy === 'build'}><Sparkles className="h-4 w-4 mr-1" />{busy === 'build' ? 'Building…' : 'Build with AI'}</Button>
            </div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Name</Label><Input value={auto.name} onChange={e => setAuto({ ...auto, name: e.target.value })} /></div>
              <div className="space-y-1"><Label>Trigger</Label>
                <select className={selectCls} value={auto.trigger} onChange={e => setAuto({ ...auto, trigger: e.target.value })}>
                  <option value="MANUAL">Manual (Run button or agents)</option><option value="SCHEDULE">Schedule</option><option value="WEBHOOK">Webhook (another app calls it)</option>
                </select>
              </div>
            </div>
            {auto.trigger === 'SCHEDULE' && <div className="space-y-1"><Label>Runs every</Label>
              <select className={selectCls} value={auto.scheduleEvery} onChange={e => setAuto({ ...auto, scheduleEvery: e.target.value })}>
                <option value="HOURLY">Hour</option><option value="DAILY">Day</option><option value="WEEKLY">Week</option>
              </select>
            </div>}
            <div className="space-y-1"><Label>Description</Label><Input value={auto.description} onChange={e => setAuto({ ...auto, description: e.target.value })} /></div>
            <div className="space-y-1">
              <div className="flex items-center justify-between"><Label>Steps (JSON)</Label>
                <button type="button" className="text-xs text-violet-500 flex items-center gap-1" onClick={() => setShowGuide(!showGuide)}>{showGuide ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}Step guide</button>
              </div>
              {showGuide && <div className="text-xs text-muted-foreground space-y-1 rounded-md bg-muted/50 p-2">
                <p><b>http</b> — call an API: connection, method, path, query, headers, body (or url for a public page).</p>
                <p><b>ai</b> — ask the AI: prompt (set json: true to get JSON back).</p>
                <p><b>agent_task</b> — hand work to an agent: agent, title, description.</p>
                <p><b>condition</b> — left, op (==, !=, &gt;, &lt;, contains, exists, empty), right; stops the run if false.</p>
                <p><b>app</b> — use an app that is already connected (Gmail, Google Drive, Calendar, GitHub, OneDrive): action, query, id, days, repo, path. No key needed.</p>
                <p>Up to {data?.maxSteps ?? 100} steps per automation.</p>
                <p><b>set</b> — build a value. <b>email_draft</b> — queue an email for your approval. <b>delay</b> — wait up to 10 seconds.</p>
                <p>Use {'{{input.field}}'} for trigger data and {'{{steps.name.text}}'} or {'{{steps.0.json.path}}'} for earlier results. Add &quot;continueOnError&quot;: true to keep going after a failure.</p>
              </div>}
              <Textarea rows={10} className="font-mono text-xs" value={auto.steps} onChange={e => setAuto({ ...auto, steps: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto.requireApproval} onChange={e => setAuto({ ...auto, requireApproval: e.target.checked })} />Always ask for my approval before it runs</label>
            <div className="flex gap-2">
              <Button onClick={saveAuto} disabled={busy === 'auto'}>{auto.id ? 'Save changes' : 'Save automation'}</Button>
              {(auto.id || auto.name) && <Button variant="ghost" onClick={() => setAuto(blankAuto)}>Cancel</Button>}
            </div>
          </CardContent>
        </Card>
      </div>}

      {tab === 'connections' && <div className="max-w-3xl">
        <ApiConnections />
      </div>}

      {tab === 'suggestions' && <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Lightbulb className="h-5 w-5 text-amber-500" />Suggested for your business</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">Your agents look at the apps you&apos;ve connected and your business, and suggest automations. Nothing runs until you accept it.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={focus} onChange={e => setFocus(e.target.value)} placeholder="Optional focus, e.g. more kit sales, agency outreach, admin time" />
            <Button onClick={suggest} disabled={busy === 'suggest'} className="shrink-0"><Sparkles className="h-4 w-4 mr-1" />{busy === 'suggest' ? 'Thinking…' : 'Suggest automations'}</Button>
          </div>
          <div className="divide-y">
            {suggestions.map(a => (
              <div key={a.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <p className="font-medium">{a.name}</p>
                    {a.suggestionReason && <p className="text-xs text-muted-foreground">{a.suggestionReason}</p>}
                    <p className="text-[11px] text-muted-foreground mt-0.5">{Array.isArray(a.steps) ? a.steps.length : 0} steps · suggested by {a.createdBy}</p>
                  </div>
                  <Button size="sm" onClick={() => acceptSug(a)} disabled={busy === `acc-${a.id}`}><Check className="h-4 w-4 mr-1" />Accept</Button>
                  <Button size="sm" variant="outline" asChild><Link href={`/dashboard/automations/${a.id}`}><ExternalLink className="h-4 w-4 mr-1" />Open</Link></Button>
                  <Button size="sm" variant="ghost" title="Dismiss" onClick={() => dismissSug(a)} disabled={busy === `dis-${a.id}`}><X className="h-4 w-4" /></Button>
                </div>
                <FlowDiagram steps={Array.isArray(a.steps) ? a.steps : []} trigger={a.trigger} compact />
              </div>
            ))}
            {data && !suggestions.length && <p className="text-sm text-muted-foreground py-2">No suggestions waiting.</p>}
          </div>
        </CardContent>
      </Card>}

      {tab === 'mine' && <Card>
        <CardHeader><CardTitle className="text-lg">Your automations</CardTitle></CardHeader>
        <CardContent className="divide-y">
          {mine.map(a => {
            const lr = latestRun(a.id);
            const hook = `${origin}/api/automations/hook/${a.webhookToken}`;
            return (
              <div key={a.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <p className="font-medium">{a.name}</p>
                    {a.description && <p className="text-xs text-muted-foreground">{a.description}</p>}
                    <p className="text-[11px] mt-0.5 text-muted-foreground">
                      {a.trigger === 'SCHEDULE' ? `Every ${String(a.scheduleEvery ?? 'DAILY').toLowerCase().replace('ly', '').replace('dai', 'day')}` : a.trigger.toLowerCase()} · {Array.isArray(a.steps) ? a.steps.length : 0} steps · last run {fmt(a.lastRunAt)} <span className={tone(a.lastStatus)}>{a.lastStatus ? `(${a.lastStatus.toLowerCase().replace('_', ' ')})` : ''}</span>{a.createdBy !== 'user' ? ` · built by ${a.createdBy}` : ''}{a.requireApproval ? ' · asks for approval' : ''}
                    </p>
                  </div>
                  <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={a.isActive} onChange={async e => { const on = e.target.checked; if (await post({ action: 'toggle', id: a.id, isActive: on }, 'toggle')) { toast.success(on ? 'Switched on' : 'Switched off'); load(); } }} />On</label>
                  <Button size="sm" onClick={() => runAuto(a)} disabled={busy === `run-${a.id}`}><Play className="h-4 w-4 mr-1" />{busy === `run-${a.id}` ? 'Running…' : 'Run'}</Button>
                  <Button size="sm" variant="outline" asChild><Link href={`/dashboard/automations/${a.id}`}><ExternalLink className="h-4 w-4 mr-1" />Open</Link></Button>
                  <Button size="sm" variant="ghost" title="Edit" onClick={() => editAuto(a)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" title="Delete" onClick={async () => { if (await post({ action: 'delete', id: a.id }, 'del')) { toast.success('Deleted'); load(); } }}><Trash2 className="h-4 w-4" /></Button>
                </div>
                <FlowDiagram steps={Array.isArray(a.steps) ? a.steps : []} log={lr?.log} currentStep={lr?.currentStep} status={lr?.status} trigger={a.trigger} compact />
                <Input className="h-8 text-xs font-mono" placeholder='Test input (JSON, optional) e.g. {"email":"jo@example.com"}' value={testInput[a.id] ?? ''} onChange={e => setTestInput({ ...testInput, [a.id]: e.target.value })} />
                {a.trigger === 'WEBHOOK' && origin && <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground shrink-0">Webhook URL{!a.isActive ? ' (switch on to use)' : ''}:</span>
                  <code className="truncate bg-muted px-1 rounded">{hook}</code>
                  <Button size="sm" variant="ghost" title="Copy" onClick={() => copy(hook)}><Copy className="h-3 w-3" /></Button>
                </div>}
              </div>
            );
          })}
          {data && !mine.length && <p className="text-sm text-muted-foreground py-2">No automations yet — open Build new and let AI build one, or ask an agent in Chat.</p>}
        </CardContent>
      </Card>}

      {tab === 'runs' && <Card>
        <CardHeader><CardTitle className="text-lg">Recent runs</CardTitle></CardHeader>
        <CardContent className="divide-y">
          {data?.runs.map(r => (
            <div key={r.id} className="py-2">
              <button type="button" className="flex w-full items-center gap-2 text-left text-sm" onClick={() => setOpenRun(openRun === r.id ? '' : r.id)}>
                {openRun === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                <span className="font-medium flex-1 truncate">{r.automationName}</span>
                <span className={`text-xs ${tone(r.status)}`}>{r.status.toLowerCase().replace('_', ' ')}</span>
                <span className="text-xs text-muted-foreground">{r.trigger.toLowerCase()} · {fmt(r.startedAt)}</span>
              </button>
              {openRun === r.id && <div className="mt-2 ml-6 space-y-2">
                {r.error && <p className="text-xs text-red-500">{r.error}</p>}
                {(r.log ?? []).map((l: any) => (
                  <div key={l.index} className="text-xs">
                    <p><span className={l.status === 'error' ? 'text-red-500' : l.status === 'stopped' ? 'text-amber-500' : 'text-emerald-500'}>●</span> {l.index + 1}. {l.name} <span className="text-muted-foreground">({l.type}, {l.ms} ms)</span> — {l.summary}</p>
                    {l.output && <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-[11px]">{String(l.output)}</pre>}
                  </div>
                ))}
                {r.status === 'FAILED' && !fixes[r.id] && <Button size="sm" variant="outline" onClick={() => fix(r)} disabled={busy === `fix-${r.id}`}><Wrench className="h-4 w-4 mr-1" />{busy === `fix-${r.id}` ? 'Thinking…' : 'Fix with AI'}</Button>}
                {fixes[r.id] && <div className="rounded-md bg-muted/50 p-2 space-y-2">
                  <p className="text-xs whitespace-pre-wrap">{fixes[r.id].explanation}</p>
                  <pre className="max-h-48 overflow-auto rounded bg-muted p-2 text-[11px]">{JSON.stringify(fixes[r.id].steps, null, 2)}</pre>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => applyFix(r)} disabled={busy === `apply-${r.id}`}>Apply fix</Button>
                    <Button size="sm" variant="ghost" onClick={() => setFixes(x => { const n = { ...x }; delete n[r.id]; return n; })}>Dismiss</Button>
                  </div>
                </div>}
              </div>}
            </div>
          ))}
          {data && !data.runs.length && <p className="text-sm text-muted-foreground py-2">No runs yet.</p>}
        </CardContent>
      </Card>}
    </div>
  );
}
