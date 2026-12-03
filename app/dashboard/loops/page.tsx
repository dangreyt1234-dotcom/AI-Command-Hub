'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { RefreshCw, Plus, Play, Pause, Eye, Loader2, Trash2 } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

export default function LoopsPage() {
  const [loops, setLoops] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [viewRuns, setViewRuns] = useState<any>(null);
  const [form, setForm] = useState({ name: '', objective: '', targetDesc: '', maxIterations: 5, frequency: 'MANUAL', agentIds: [] as string[], budgetCap: 2 });

  const load = () => Promise.all([
    fetch('/api/loops').then(r => r.json()).then(setLoops),
    fetch('/api/agents').then(r => r.json()).then(setAgents),
  ]).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.name || !form.objective) { toast.error('Name and objective required'); return; }
    await fetch('/api/loops', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    toast.success('Loop created'); setShowNew(false); load();
  };

  const runLoop = async (id: string) => {
    setRunning(id);
    try {
      setTimeout(() => window.dispatchEvent(new Event('live-work-changed')), 800);
      const res = await fetch(`/api/loops/${id}/run`, { method: 'POST' });
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let partialRead = '';
      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;
        partialRead += decoder.decode(value, { stream: true });
        const lines = partialRead.split('\n');
        partialRead = lines.pop() ?? '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const p = JSON.parse(line.slice(6));
              if (p.status === 'completed') toast.success(`Iteration ${p.iteration} done`);
              if (p.status === 'error') toast.error(p.message);
            } catch {}
          }
        }
      }
    } catch (err: any) { toast.error(err?.message ?? 'Failed'); }
    setRunning(null); load();
  };

  const deleteLoop = async (id: string, name: string) => {
    if (!window.confirm(`Delete loop "${name}" and its run history? This cannot be undone.`)) return;
    const res = await fetch(`/api/loops/${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Loop deleted'); load(); } else toast.error('Could not delete loop');
  };

  const toggleAgent = (id: string) => setForm(f => ({ ...f, agentIds: f.agentIds.includes(id) ? f.agentIds.filter(a => a !== id) : [...f.agentIds, id] }));

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center justify-between">
          <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><RefreshCw className="h-5 w-5 text-purple-500" />Agent Loops</h1>
            <p className="text-sm text-muted-foreground">Iterative cycles where agents review, fix, and research</p></div>
          <Button size="sm" onClick={() => setShowNew(true)}><Plus className="h-4 w-4 mr-1" />New Loop</Button>
        </div>
      </FadeIn>

      <div className="space-y-3">
        {(loops ?? []).length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">No loops yet.</CardContent></Card> :
          (loops ?? []).map((loop: any) => (
            <Card key={loop.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm">{loop.name}</h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{loop.objective}</p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <Badge variant={loop.status === 'RUNNING' ? 'default' : 'secondary'} className="text-xs">{loop.status}</Badge>
                      <Badge variant="outline" className="text-xs">{loop.frequency}</Badge>
                      <span className="text-xs text-muted-foreground font-mono">{loop.iterationCount}/{loop.maxIterations} runs</span>
                      <span className="text-xs text-muted-foreground font-mono">£{loop.budgetUsed?.toFixed?.(4) ?? '0'}/{loop.budgetCap}</span>
                    </div>
                    <div className="flex gap-1 mt-2">
                      {(loop.agents ?? []).map((la: any) => <span key={la.id} className="text-xs">{la.agent?.avatar}</span>)}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => setViewRuns(loop)}><Eye className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" onClick={() => runLoop(loop.id)} disabled={running === loop.id}>
                      {running === loop.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    </Button>
                    <Button size="sm" variant="outline" aria-label="Delete loop" onClick={() => deleteLoop(loop.id, loop.name)} disabled={running === loop.id}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      {/* Run History */}
      <Sheet open={!!viewRuns} onOpenChange={() => setViewRuns(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Run History: {viewRuns?.name}</SheetTitle></SheetHeader>
          <div className="space-y-3 mt-4">
            {(viewRuns?.runs ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No runs yet</p> :
              (viewRuns?.runs ?? []).map((run: any) => (
                <Card key={run.id}><CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-2"><Badge variant="outline" className="text-xs">Iteration {run.iteration}</Badge><span className="text-xs text-muted-foreground font-mono">£{run.costEstimate?.toFixed?.(4)}</span></div>
                  <p className="text-xs whitespace-pre-wrap font-mono max-h-40 overflow-y-auto">{run.findings}</p>
                </CardContent></Card>
              ))}
          </div>
        </SheetContent>
      </Sheet>

      {/* New Loop */}
      <Sheet open={showNew} onOpenChange={setShowNew}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Create Loop</SheetTitle></SheetHeader>
          <div className="space-y-4 mt-4">
            <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="QA Fix Loop" /></div>
            <div><Label>Objective</Label><Textarea value={form.objective} onChange={(e) => setForm({...form, objective: e.target.value})} rows={3} placeholder="What should this loop achieve?" /></div>
            <div><Label>Target</Label><Input value={form.targetDesc} onChange={(e) => setForm({...form, targetDesc: e.target.value})} placeholder="What to review/fix" /></div>
            <div><Label>Max Iterations</Label><Input type="number" value={form.maxIterations} onChange={(e) => setForm({...form, maxIterations: parseInt(e.target.value)})} /></div>
            <div><Label>Frequency</Label>
              <select className="w-full p-2 rounded-lg border bg-background text-foreground" value={form.frequency} onChange={(e) => setForm({...form, frequency: e.target.value})}>
                <option value="MANUAL">Manual</option><option value="HOURLY">Hourly</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option>
              </select></div>
            <div><Label>Budget Cap (£)</Label><Input type="number" step="0.5" value={form.budgetCap} onChange={(e) => setForm({...form, budgetCap: parseFloat(e.target.value)})} /></div>
            <div><Label>Agents (click to select)</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {(agents ?? []).map((a: any) => (
                  <button key={a.id} onClick={() => toggleAgent(a.id)} className={`p-2 rounded-lg border text-left text-xs transition-colors ${form.agentIds.includes(a.id) ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent'}`}>
                    <span className="mr-1">{a.avatar}</span>{a.name}
                  </button>
                ))}
              </div>
            </div>
            <Button className="w-full" onClick={create}><Plus className="h-4 w-4 mr-1" />Create Loop</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
