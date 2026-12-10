'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { CalendarDays, ChevronLeft, ChevronRight, Check, SkipForward, Trash2, Play, Plus, Bot, User } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

type Item = { id: string; title: string; description?: string | null; day: string; kind: string; agentName?: string | null; priority: string; status: string; taskId?: string | null; createdBy: string };
type Agent = { id: string; name: string; avatar?: string | null };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const selectCls = 'flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const statusTone: Record<string, string> = { SCHEDULED: 'text-muted-foreground', RELEASED: 'text-blue-500', DONE: 'text-emerald-500', SKIPPED: 'text-muted-foreground line-through' };

function ItemRow({ item, onAct }: { item: Item; onAct: (body: any, msg: string) => void }) {
  const agent = item.kind === 'AGENT_TASK';
  return (
    <div className="flex items-start gap-2 py-2 border-b last:border-0">
      {agent ? <Bot className="h-4 w-4 mt-0.5 text-violet-500 shrink-0" /> : <User className="h-4 w-4 mt-0.5 text-amber-500 shrink-0" />}
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${item.status === 'DONE' || item.status === 'SKIPPED' ? 'line-through text-muted-foreground' : ''}`}>{item.title}</p>
        {item.description && <p className="text-xs text-muted-foreground whitespace-pre-wrap">{item.description}</p>}
        <p className="text-[11px] mt-0.5"><span className={statusTone[item.status] ?? ''}>{item.status === 'RELEASED' ? 'Sent to the task queue' : item.status.toLowerCase()}</span> · {agent ? item.agentName ?? 'no agent' : 'for you'} · {item.priority.toLowerCase()}{item.createdBy !== 'user' ? ` · set by ${item.createdBy}` : ''}</p>
      </div>
      <div className="flex gap-1 shrink-0">
        {!agent && item.status === 'SCHEDULED' && <>
          <Button size="sm" variant="outline" title="Mark done" onClick={() => onAct({ action: 'update', id: item.id, status: 'DONE' }, 'Marked done')}><Check className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" title="Skip" onClick={() => onAct({ action: 'update', id: item.id, status: 'SKIPPED' }, 'Skipped')}><SkipForward className="h-4 w-4" /></Button>
        </>}
        {agent && item.status === 'SCHEDULED' && <Button size="sm" variant="outline" title="Run now" onClick={() => onAct({ action: 'runNow', id: item.id }, 'Sent to the agents now')}><Play className="h-4 w-4" /></Button>}
        {(item.status === 'DONE' || item.status === 'SKIPPED') && <Button size="sm" variant="ghost" title="Undo" onClick={() => onAct({ action: 'update', id: item.id, status: 'SCHEDULED' }, 'Restored')}>↺</Button>}
        <Button size="sm" variant="ghost" title="Delete" onClick={() => onAct({ action: 'delete', id: item.id }, 'Deleted')}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export default function CalendarPage() {
  const [today, setToday] = useState('');
  const [month, setMonth] = useState('');
  const [selected, setSelected] = useState('');
  const [data, setData] = useState<{ items: Item[]; overdue: Item[]; agents: Agent[] } | null>(null);
  const [form, setForm] = useState({ title: '', description: '', kind: 'USER_ACTION', agentId: '', priority: 'MEDIUM' });

  const gridStart = useMemo(() => {
    if (!month) return '';
    const first = `${month}-01`;
    const dow = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    return addDays(first, -dow);
  }, [month]);

  const load = useCallback(async () => {
    try {
      const q = gridStart ? `?from=${gridStart}&to=${addDays(gridStart, 41)}` : '';
      const d = await fetch(`/api/calendar${q}`).then(r => r.json());
      if (d.error) { toast.error(d.error); return; }
      setData(d);
      if (!today) { setToday(d.today); setMonth(d.today.slice(0, 7)); setSelected(d.today); }
      if (d.released?.length) toast.success(`${d.released.length} item(s) due today sent to your agents`);
    } catch (e) { console.error(e); toast.error('Could not load the calendar'); }
  }, [gridStart, today]);

  useEffect(() => { load(); }, [load]);

  const act = async (body: any, msg: string) => {
    try {
      const res = await fetch('/api/calendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) { toast.error(d.error || 'Could not save'); return false; }
      toast.success(msg); await load(); return true;
    } catch (e) { console.error(e); toast.error('Could not save'); return false; }
  };

  const add = async () => {
    if (!form.title.trim()) { toast.error('Add a title'); return; }
    if (form.kind === 'AGENT_TASK' && !form.agentId) { toast.error('Pick an agent'); return; }
    if (await act({ action: 'create', date: selected, ...form }, 'Added to the calendar')) setForm(f => ({ ...f, title: '', description: '' }));
  };

  const shiftMonth = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  };

  if (!data || !month) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const byDay = new Map<string, Item[]>();
  for (const i of data.items) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const todayMine = (byDay.get(today) ?? []).filter(i => i.kind === 'USER_ACTION');
  const selItems = byDay.get(selected) ?? [];

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><CalendarDays className="h-5 w-5" />Calendar</h1>
        <p className="text-sm text-muted-foreground mt-1">Your agents and the Overseer plan work across days here. Agent items run automatically on their day; your actions show in today&apos;s list below.</p>
      </FadeIn>

      <Card>
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><User className="h-4 w-4 text-amber-500" />Today — your actions ({todayMine.filter(i => i.status === 'SCHEDULED').length} to do)</CardTitle></CardHeader>
        <CardContent>
          {todayMine.length || data.overdue.length ? <>
            {todayMine.map(i => <ItemRow key={i.id} item={i} onAct={act} />)}
            {data.overdue.length > 0 && <>
              <p className="text-xs font-medium text-destructive mt-3">Overdue</p>
              {data.overdue.map(i => <ItemRow key={i.id} item={{ ...i, title: `${i.title} (${dayLabel(i.day)})` }} onAct={act} />)}
            </>}
          </> : <p className="text-sm text-muted-foreground">Nothing for you today. The Overseer adds daily actions as it plans, or add your own below.</p>}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm">{monthLabel(month)}</CardTitle>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>Today</Button>
              <Button size="sm" variant="ghost" onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-[11px] text-muted-foreground mb-1">{WEEKDAYS.map(w => <div key={w} className="text-center">{w}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {days.map(d => {
                const its = byDay.get(d) ?? [];
                const agentN = its.filter(i => i.kind === 'AGENT_TASK').length;
                const mineN = its.length - agentN;
                return (
                  <button key={d} onClick={() => setSelected(d)}
                    className={`min-h-[52px] sm:min-h-[84px] rounded-md p-1 text-left align-top transition-colors ${d === selected ? 'ring-2 ring-primary' : ''} ${d.slice(0, 7) === month ? 'bg-muted/40 hover:bg-muted' : 'opacity-40 hover:opacity-70'}`}>
                    <span className={`text-xs ${d === today ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold' : ''}`}>{Number(d.slice(8))}</span>
                    <div className="hidden sm:block space-y-0.5 mt-0.5">
                      {its.slice(0, 3).map(i => <p key={i.id} className={`truncate text-[10px] rounded px-1 ${i.kind === 'AGENT_TASK' ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'} ${i.status === 'DONE' || i.status === 'SKIPPED' ? 'line-through opacity-60' : ''}`}>{i.title}</p>)}
                      {its.length > 3 && <p className="text-[10px] text-muted-foreground">+{its.length - 3} more</p>}
                    </div>
                    <div className="flex gap-0.5 mt-1 sm:hidden">
                      {agentN > 0 && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
                      {mineN > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2 flex gap-3"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-500" />Agent work</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />Your actions</span></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">{dayLabel(selected)}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>{selItems.length ? selItems.map(i => <ItemRow key={i.id} item={i} onAct={act} />) : <p className="text-sm text-muted-foreground">Nothing scheduled.</p>}</div>
            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium">Add to this day</p>
              <div className="grid grid-cols-2 gap-2">
                <div><Label className="text-xs">Type</Label>
                  <select className={selectCls} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>
                    <option value="USER_ACTION">Action for me</option>
                    <option value="AGENT_TASK">Agent task</option>
                  </select></div>
                <div><Label className="text-xs">Priority</Label>
                  <select className={selectCls} value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
                    {['URGENT', 'HIGH', 'MEDIUM', 'LOW'].map(p => <option key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</option>)}
                  </select></div>
              </div>
              {form.kind === 'AGENT_TASK' && <div><Label className="text-xs">Agent</Label>
                <select className={selectCls} value={form.agentId} onChange={e => setForm({ ...form, agentId: e.target.value })}>
                  <option value="">Choose an agent…</option>
                  {data.agents.map(a => <option key={a.id} value={a.id}>{a.avatar ? `${a.avatar} ` : ''}{a.name}</option>)}
                </select></div>}
              <Input placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
              <textarea className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm" placeholder={form.kind === 'AGENT_TASK' ? 'What should the agent do?' : 'Details (optional)'} rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              <Button className="w-full" onClick={add}><Plus className="h-4 w-4 mr-1" />Add</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
