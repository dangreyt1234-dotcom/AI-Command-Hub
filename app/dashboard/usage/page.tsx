'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart3, Zap, Clock, DollarSign } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';

export default function UsagePage() {
  const [data, setData] = useState<any>(null);
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/usage').then(r => r.json()),
      fetch('/api/agents').then(r => r.json()),
    ]).then(([usage, ag]) => { setData(usage); setAgents(ag); }).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const dailyCost = data?.daily?._sum?.costEstimate ?? 0;
  const monthlyCost = data?.monthly?._sum?.costEstimate ?? 0;
  const dailyCalls = data?.daily?._count ?? 0;
  const monthlyCalls = data?.monthly?._count ?? 0;
  const dailyCap = data?.settings?.dailyBudgetCap ?? 10;
  const monthlyCap = data?.settings?.monthlyBudgetCap ?? 100;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><BarChart3 className="h-5 w-5 text-orange-500" />Cost Controls & Usage</h1>
        <p className="text-sm text-muted-foreground">Monitor spending, tokens, and agent costs</p>
      </FadeIn>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Today Spend', value: `£${dailyCost?.toFixed?.(4)}`, sub: `of £${dailyCap} cap`, icon: DollarSign, color: 'text-green-500' },
          { label: 'Monthly Spend', value: `£${monthlyCost?.toFixed?.(4)}`, sub: `of £${monthlyCap} cap`, icon: DollarSign, color: 'text-blue-500' },
          { label: 'Today Calls', value: dailyCalls, sub: 'API calls', icon: Zap, color: 'text-yellow-500' },
          { label: 'Monthly Calls', value: monthlyCalls, sub: 'API calls', icon: Clock, color: 'text-purple-500' },
        ].map(s => (
          <Card key={s.label}><CardContent className="p-4">
            <s.icon className={`h-4 w-4 ${s.color} mb-2`} />
            <p className="text-xl font-bold font-mono">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-xs text-muted-foreground">{s.sub}</p>
          </CardContent></Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle className="text-sm">Cost by Agent (This Month)</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-2">
            {(data?.byAgent ?? []).map((row: any) => {
              const agent = (agents ?? []).find((a: any) => a?.id === row?.agentId);
              return (
                <div key={row.agentId} className="flex items-center gap-3">
                  <span className="text-sm">{agent?.avatar ?? '🤖'}</span>
                  <span className="text-sm flex-1">{agent?.name ?? 'Unknown'}</span>
                  <span className="text-xs font-mono">{row._count} calls</span>
                  <span className="text-xs font-mono font-bold">£{(row._sum?.costEstimate ?? 0)?.toFixed?.(4)}</span>
                </div>
              );
            })}
            {(data?.byAgent ?? []).length === 0 && <p className="text-sm text-muted-foreground">No usage this month</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
