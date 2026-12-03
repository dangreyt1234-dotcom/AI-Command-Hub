'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Brain, Bot, ListTodo, RefreshCw, Shield, Lightbulb, Briefcase, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { FadeIn, Stagger, StaggerItem } from '@/components/ui/animate';
import Link from 'next/link';

export default function DashboardHome() {
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [agents, tasks, loops, approvals, instructions, biz, usage] = await Promise.all([
          fetch('/api/agents').then(r => r.json()),
          fetch('/api/tasks').then(r => r.json()),
          fetch('/api/loops').then(r => r.json()),
          fetch('/api/approvals').then(r => r.json()),
          fetch('/api/instructions').then(r => r.json()),
          fetch('/api/business').then(r => r.json()),
          fetch('/api/usage').then(r => r.json()),
        ]);
        setData({ agents, tasks, loops, approvals, instructions, biz, usage });
      } catch (err) { console.error(err); }
      setLoading(false);
    }
    load();
  }, []);

  const activeAgents = (data.agents ?? []).filter((a: any) => a?.isActive)?.length ?? 0;
  const pendingApprovals = (data.approvals ?? []).filter((a: any) => a?.status === 'PENDING')?.length ?? 0;
  const activeTasks = (data.tasks ?? []).filter((t: any) => t?.status === 'IN_PROGRESS')?.length ?? 0;
  const runningLoops = (data.loops ?? []).filter((l: any) => l?.status === 'RUNNING')?.length ?? 0;
  const pendingInstructions = (data.instructions ?? []).filter((i: any) => !i?.isDone)?.length ?? 0;
  const activeBiz = (data.biz ?? []).find((b: any) => b?.isActive);
  const monthlySpend = data.usage?.monthly?._sum?.costEstimate ?? 0;

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center gap-3 mb-2">
          <Brain className="h-8 w-8 text-primary" />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Command Centre</h1>
            <p className="text-sm text-muted-foreground">Your AI business operations at a glance</p>
          </div>
        </div>
      </FadeIn>

      {pendingApprovals > 0 && (
        <FadeIn>
          <Link href="/dashboard/approvals">
            <Card className="border-amber-500/50 bg-amber-500/5 cursor-pointer hover:bg-amber-500/10 transition-colors">
              <CardContent className="flex items-center gap-3 p-4">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                <span className="font-medium text-amber-600 dark:text-amber-400">{pendingApprovals} approval{pendingApprovals > 1 ? 's' : ''} waiting</span>
              </CardContent>
            </Card>
          </Link>
        </FadeIn>
      )}

      <Stagger staggerDelay={0.05}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Active Agents', value: activeAgents, icon: Bot, href: '/dashboard/agents', color: 'text-blue-500' },
            { label: 'Active Tasks', value: activeTasks, icon: ListTodo, href: '/dashboard/tasks', color: 'text-green-500' },
            { label: 'Running Loops', value: runningLoops, icon: RefreshCw, href: '/dashboard/loops', color: 'text-purple-500' },
            { label: 'Monthly Spend', value: `£${monthlySpend?.toFixed?.(4) ?? '0.00'}`, icon: Briefcase, href: '/dashboard/usage', color: 'text-orange-500' },
          ].map((stat) => (
            <StaggerItem key={stat.label}>
              <Link href={stat.href}>
                <Card className="cursor-pointer hover:shadow-lg transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 mb-2"><stat.icon className={`h-4 w-4 ${stat.color}`} /></div>
                    <p className="text-2xl font-bold font-mono">{stat.value}</p>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                  </CardContent>
                </Card>
              </Link>
            </StaggerItem>
          ))}
        </div>
      </Stagger>

      {activeBiz && (
        <FadeIn>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Briefcase className="h-4 w-4 text-primary" />Active Business</CardTitle></CardHeader>
            <CardContent>
              <h3 className="font-semibold">{activeBiz.name}</h3>
              <p className="text-sm text-muted-foreground">{activeBiz.description}</p>
              <Badge variant="secondary" className="mt-2">{activeBiz.stage}</Badge>
            </CardContent>
          </Card>
        </FadeIn>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <FadeIn>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Shield className="h-4 w-4 text-amber-500" />Pending Approvals</CardTitle></CardHeader>
            <CardContent>
              {pendingApprovals === 0 ? <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> All clear</p> :
                (data.approvals ?? []).filter((a: any) => a?.status === 'PENDING').slice(0, 3).map((a: any) => (
                  <div key={a.id} className="flex items-center gap-2 py-2 border-b border-border last:border-0">
                    <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="text-sm truncate">{a.title}</span>
                    <Badge variant="outline" className="ml-auto text-xs shrink-0">{a.agentName}</Badge>
                  </div>
                ))}
            </CardContent>
          </Card>
        </FadeIn>
        <FadeIn>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Lightbulb className="h-4 w-4 text-yellow-500" />Actions Needed</CardTitle></CardHeader>
            <CardContent>
              {pendingInstructions === 0 ? <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Nothing pending</p> :
                (data.instructions ?? []).filter((i: any) => !i?.isDone).slice(0, 3).map((i: any) => (
                  <div key={i.id} className="flex items-center gap-2 py-2 border-b border-border last:border-0">
                    <Clock className="h-3 w-3 text-yellow-500 shrink-0" />
                    <span className="text-sm truncate">{i.title}</span>
                  </div>
                ))}
            </CardContent>
          </Card>
        </FadeIn>
      </div>

      <FadeIn>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><ListTodo className="h-4 w-4 text-green-500" />Recent Tasks</CardTitle></CardHeader>
          <CardContent>
            {(data.tasks ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No tasks yet</p> :
              (data.tasks ?? []).slice(0, 5).map((t: any) => (
                <div key={t.id} className="flex items-center gap-2 py-2 border-b border-border last:border-0">
                  <span className="text-sm flex-1 truncate">{t.title}</span>
                  <Badge variant={t.status === 'DONE' ? 'default' : 'secondary'} className="text-xs">{t.status?.replace?.('_', ' ')}</Badge>
                </div>
              ))}
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  );
}
