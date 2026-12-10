'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ListTodo, Plus, Play, Users, Loader2, Trash2 } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';
import { SimpleTabs } from '@/components/ui/simple-tabs';

export default function TasksPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<string>('');
  const [showResult, setShowResult] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', goal: '', priority: 'MEDIUM', agentIds: [] as string[], isTeamProject: false });
  const [tab, setTab] = useState('active');

  const load = () => Promise.all([
    fetch('/api/tasks').then(r => r.json()).then(setTasks),
    fetch('/api/agents').then(r => r.json()).then(setAgents),
  ]).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.title) { toast.error('Title required'); return; }
    await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, isTeamProject: form.agentIds.length > 1 }) });
    toast.success('Task created'); setShowNew(false); load();
  };

  const runTask = async (id: string) => {
    setRunning(id); setResult(''); setShowResult(true);
    try {
      setTimeout(() => window.dispatchEvent(new Event('live-work-changed')), 800);
      const res = await fetch(`/api/tasks/${id}/run`, { method: 'POST' });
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
              const parsed = JSON.parse(line.slice(6));
              if (parsed.chunk) setResult(prev => prev + parsed.chunk);
              if (parsed.status === 'completed') { toast.success('Task completed'); }
              if (parsed.status === 'error') toast.error(parsed.message);
            } catch {}
          }
        }
      }
    } catch (err: any) { toast.error(err?.message ?? 'Failed'); }
    setRunning(null); load();
  };

  const deleteTask = async (id: string, title: string) => {
    if (!window.confirm(`Delete task "${title}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Task deleted'); load(); } else toast.error('Could not delete task');
  };

  const toggleAgent = (id: string) => setForm(f => ({ ...f, agentIds: f.agentIds.includes(id) ? f.agentIds.filter(a => a !== id) : [...f.agentIds, id] }));

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const FINISHED = ['DONE', 'COMPLETED', 'CANCELLED', 'FAILED'];
  const all = tasks ?? [];
  const groups = {
    needs: all.filter((t: any) => t.status === 'NEEDS_APPROVAL'),
    finished: all.filter((t: any) => FINISHED.includes(t.status)),
    active: all.filter((t: any) => t.status !== 'NEEDS_APPROVAL' && !FINISHED.includes(t.status)),
  };
  const shown = groups[tab as keyof typeof groups] ?? groups.active;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center justify-between">
          <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><ListTodo className="h-5 w-5 text-green-500" />Tasks & Teams</h1>
            <p className="text-sm text-muted-foreground">Create tasks and assign agent teams to build things together</p></div>
          <Button size="sm" onClick={() => setShowNew(true)}><Plus className="h-4 w-4 mr-1" />New Task</Button>
        </div>
      </FadeIn>

      <SimpleTabs value={tab} onChange={setTab} tabs={[
        { value: 'active', label: 'In progress', count: groups.active.length },
        { value: 'needs', label: 'Needs you', count: groups.needs.length },
        { value: 'finished', label: 'Finished', count: groups.finished.length },
      ]} />

      <div className="space-y-3">
        {shown.length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">{(tasks ?? []).length === 0 ? 'No tasks yet. Create one to get started.' : 'Nothing in this tab.'}</CardContent></Card> :
          shown.map((task: any) => (
            <Card key={task.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm">{task.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{task.description}</p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <Badge variant={task.status === 'DONE' ? 'default' : task.status === 'NEEDS_APPROVAL' ? 'destructive' : 'secondary'} className="text-xs">{task.status?.replace?.('_', ' ')}</Badge>
                      <Badge variant="outline" className="text-xs">{task.priority}</Badge>
                      {task.isTeamProject && <Badge variant="outline" className="text-xs"><Users className="h-3 w-3 mr-1" />Team</Badge>}
                      {(task.agents ?? []).map((ta: any) => <span key={ta.id} className="text-xs text-muted-foreground">{ta.agent?.avatar} {ta.agent?.name}</span>)}
                    </div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => runTask(task.id)} disabled={running === task.id}>
                    {running === task.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  </Button>
                  <Button size="sm" variant="outline" aria-label="Delete task" onClick={() => deleteTask(task.id, task.title)} disabled={running === task.id}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                {task.result && <div className="mt-3 p-3 bg-muted rounded-lg text-xs font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">{task.result}</div>}
              </CardContent>
            </Card>
          ))}
      </div>

      {/* Result Sheet */}
      <Sheet open={showResult} onOpenChange={setShowResult}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Task Output</SheetTitle></SheetHeader>
          <div className="mt-4 p-3 bg-muted rounded-lg text-sm font-mono whitespace-pre-wrap">{result || 'Running...'}</div>
        </SheetContent>
      </Sheet>

      {/* New Task Sheet */}
      <Sheet open={showNew} onOpenChange={setShowNew}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Create Task</SheetTitle></SheetHeader>
          <div className="space-y-4 mt-4">
            <div><Label>Title</Label><Input value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} placeholder="What needs to be done" /></div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} rows={3} placeholder="Details..." /></div>
            <div><Label>Goal</Label><Input value={form.goal} onChange={(e) => setForm({...form, goal: e.target.value})} placeholder="What success looks like" /></div>
            <div><Label>Priority</Label>
              <select className="w-full p-2 rounded-lg border bg-background text-foreground" value={form.priority} onChange={(e) => setForm({...form, priority: e.target.value})}>
                <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
              </select></div>
            <div><Label>Assign Agents (click to select)</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {(agents ?? []).map((agent: any) => (
                  <button key={agent.id} onClick={() => toggleAgent(agent.id)} className={`p-2 rounded-lg border text-left text-xs transition-colors ${form.agentIds.includes(agent.id) ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent'}`}>
                    <span className="mr-1">{agent.avatar}</span>{agent.name}
                  </button>
                ))}
              </div>
            </div>
            <Button className="w-full" onClick={create}><Plus className="h-4 w-4 mr-1" />Create Task</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
