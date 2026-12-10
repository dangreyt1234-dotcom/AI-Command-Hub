'use client';
import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Wallet, Save, RotateCcw } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

type Row = { id: string; name: string; avatar?: string | null; budgetCap: number; budgetUsed: number };

const gbp = (n: number) => `£${(n ?? 0).toFixed(2)}`;

function CapRow({ row, onSave, onReset }: { row: Row; onSave: (cap: string) => void; onReset: () => void }) {
  const [cap, setCap] = useState(String(row.budgetCap));
  useEffect(() => setCap(String(row.budgetCap)), [row.budgetCap]);
  const over = row.budgetUsed >= row.budgetCap;
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 border-b last:border-0">
      <div className="flex-1 min-w-[140px]">
        <p className="text-sm font-medium">{row.avatar ? `${row.avatar} ` : ''}{row.name}</p>
        <p className={`text-xs ${over ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>Spent {gbp(row.budgetUsed)} of {gbp(row.budgetCap)}{over ? ' — cap reached' : ''}</p>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-sm text-muted-foreground">£</span>
        <Input className="w-24 h-9" type="number" min="0" step="0.5" inputMode="decimal" value={cap} onChange={e => setCap(e.target.value)} aria-label={`Budget cap for ${row.name}`} />
        <Button size="sm" variant="outline" onClick={() => onSave(cap)}><Save className="h-4 w-4" /></Button>
        <Button size="sm" variant="ghost" onClick={onReset} title="Reset spend to £0"><RotateCcw className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export default function BudgetPage() {
  const [data, setData] = useState<any>(null);
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [allCap, setAllCap] = useState('');

  const apply = useCallback((d: any) => {
    if (d?.error) { toast.error(d.error); return; }
    setData(d); setDaily(String(d.dailyCap)); setMonthly(String(d.monthlyCap));
  }, []);

  useEffect(() => { fetch('/api/budget').then(r => r.json()).then(apply).catch(e => { console.error(e); toast.error('Could not load budget caps'); }); }, [apply]);

  const act = async (body: any, msg: string) => {
    try {
      const res = await fetch('/api/budget', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) { toast.error(d.error || 'Could not save'); return; }
      apply(d); toast.success(msg);
    } catch (e) { console.error(e); toast.error('Could not save'); }
  };

  if (!data) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Wallet className="h-5 w-5" />Budget Caps</h1>
        <p className="text-sm text-muted-foreground mt-1">Change any spending cap whenever you like. Agents stop when a cap is reached and carry on as soon as you raise it or reset the spend.</p>
      </FadeIn>

      <Card>
        <CardHeader><CardTitle className="text-sm">Overall caps</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">Spent today {gbp(data.spentToday)} of {gbp(data.dailyCap)} · this month {gbp(data.spentMonth)} of {gbp(data.monthlyCap)}</p>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Daily cap (£)</Label><Input type="number" min="0" step="1" inputMode="decimal" value={daily} disabled={!data.isOwner} onChange={e => setDaily(e.target.value)} /></div>
            <div><Label>Monthly cap (£)</Label><Input type="number" min="0" step="5" inputMode="decimal" value={monthly} disabled={!data.isOwner} onChange={e => setMonthly(e.target.value)} /></div>
          </div>
          {data.isOwner ? <Button onClick={() => act({ action: 'setGlobal', dailyCap: daily, monthlyCap: monthly }, 'Overall caps saved')}><Save className="h-4 w-4 mr-1" />Save overall caps</Button>
            : <p className="text-xs text-muted-foreground">Only the account owner can change the overall caps.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Agent caps</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">Each agent's spend adds up over time until you reset it. Save a new cap, or tap ↺ to reset that agent's spend to £0.</p>
          <div className="flex flex-wrap items-end gap-2 p-3 bg-muted rounded-lg">
            <div><Label className="text-xs">Set every agent's cap to (£)</Label><Input className="w-28 h-9" type="number" min="0" step="0.5" inputMode="decimal" value={allCap} onChange={e => setAllCap(e.target.value)} /></div>
            <Button size="sm" disabled={!allCap} onClick={() => act({ action: 'setAllAgentCaps', cap: allCap }, 'All agent caps updated')}>Apply to all</Button>
            <Button size="sm" variant="outline" onClick={() => act({ action: 'resetAllAgents' }, 'All agent spend reset to £0')}><RotateCcw className="h-4 w-4 mr-1" />Reset all spend</Button>
          </div>
          <div>
            {data.agents.map((a: Row) => (
              <CapRow key={a.id} row={a} onSave={cap => act({ action: 'setAgentCap', id: a.id, cap }, `${a.name}: cap saved`)} onReset={() => act({ action: 'resetAgent', id: a.id }, `${a.name}: spend reset`)} />
            ))}
          </div>
        </CardContent>
      </Card>

      {data.loops.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Loop caps</CardTitle></CardHeader>
          <CardContent>
            {data.loops.map((l: Row) => (
              <CapRow key={l.id} row={l} onSave={cap => act({ action: 'setLoopCap', id: l.id, cap }, `${l.name}: cap saved`)} onReset={() => act({ action: 'resetLoop', id: l.id }, `${l.name}: spend reset`)} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
