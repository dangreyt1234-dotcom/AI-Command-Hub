'use client';
import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bot, ListTodo, RefreshCw, Shield, Lightbulb, Briefcase, AlertTriangle, CheckCircle, Clock, Activity, Zap, Moon, XCircle, CircleDot, Wallet, ArrowRight } from 'lucide-react';
import { FadeIn, Stagger, StaggerItem } from '@/components/ui/animate';
import Link from 'next/link';

const safe = (url: string) => fetch(url).then(r => (r.ok ? r.json() : null)).catch(e => { console.error(e); return null; });

function ago(d: string) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function DashboardHome() {
  const [data, setData] = useState<any>({});
  const [live, setLive] = useState<any>({ running: 0, jobs: [] });
  const [loading, setLoading] = useState(true);
  const [, setNow] = useState(0);

  const load = useCallback(async () => {
    const [agents, tasks, loops, approvals, instructions, biz, usage] = await Promise.all([
      safe('/api/agents'), safe('/api/tasks'), safe('/api/loops'), safe('/api/approvals'),
      safe('/api/instructions'), safe('/api/business'), safe('/api/usage'),
    ]);
    setData({ agents, tasks, loops, approvals, instructions, biz, usage });
    setLoading(false);
  }, []);
  const loadLive = useCallback(async () => {
    const d = await safe('/api/live');
    if (d && Array.isArray(d.jobs)) setLive(d);
  }, []);

  useEffect(() => {
    load(); loadLive();
    const a = setInterval(load, 30000);
    const b = setInterval(loadLive, 10000);
    const c = setInterval(() => setNow(n => n + 1), 15000);
    return () => { clearInterval(a); clearInterval(b); clearInterval(c); };
  }, [load, loadLive]);

  const arr = (x: any) => (Array.isArray(x) ? x : []);
  const agents = arr(data.agents), tasks = arr(data.tasks), loops = arr(data.loops), approvals = arr(data.approvals), instructions = arr(data.instructions);
  const jobs = arr(live.jobs);
  const runningJobs = jobs.filter((j: any) => j.status === 'RUNNING');
  const workingNames = new Set(runningJobs.map((j: any) => j.agentName).filter(Boolean));
  const failedRecent = jobs.filter((j: any) => j.status === 'FAILED' && Date.now() - new Date(j.updatedAt).getTime() < 86400000);
  const errorNames = new Set(failedRecent.map((j: any) => j.agentName).filter(Boolean));

  const activeAgentList = agents.filter((a: any) => a?.isActive);
  const workingAgents = activeAgentList.filter((a: any) => workingNames.has(a.name)).length;
  const errorAgents = activeAgentList.filter((a: any) => errorNames.has(a.name) && !workingNames.has(a.name)).length;
  const idleAgents = Math.max(0, activeAgentList.length - workingAgents - errorAgents);
  const pendingApprovals = approvals.filter((a: any) => a?.status === 'PENDING').length;
  const activeTasks = tasks.filter((t: any) => t?.status === 'IN_PROGRESS' || t?.status === 'QUEUED').length;
  const doneTasks = tasks.filter((t: any) => t?.status === 'DONE').length;
  const stuckTasks = tasks.filter((t: any) => t?.status === 'PAUSED' || t?.status === 'NEEDS_REVIEW').length;
  const runningLoops = loops.filter((l: any) => l?.status === 'RUNNING').length;
  const pendingInstructions = instructions.filter((i: any) => !i?.isDone).length;
  const activeBiz = arr(data.biz).find((b: any) => b?.isActive);
  const monthlySpend = Number(data.usage?.monthly?._sum?.costEstimate ?? 0);

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const stats = [
    { label: 'Agents', value: agents.length, sub: `${activeAgentList.length} switched on`, icon: Bot, href: '/dashboard/agents', tone: 'from-primary/15 text-primary' },
    { label: 'Working now', value: workingAgents, sub: `${live.running ?? 0} live job${live.running === 1 ? '' : 's'}`, icon: Zap, href: '/dashboard/live', tone: 'from-emerald-500/15 text-emerald-500' },
    { label: 'Idle', value: idleAgents, sub: 'ready for work', icon: Moon, href: '/dashboard/agents', tone: 'from-slate-500/15 text-slate-500' },
    { label: 'Errors (24h)', value: errorAgents, sub: `${failedRecent.length} failed job${failedRecent.length === 1 ? '' : 's'}`, icon: XCircle, href: '/dashboard/live', tone: 'from-red-500/15 text-red-500' },
    { label: 'Active tasks', value: activeTasks, sub: `${stuckTasks} paused or in review`, icon: ListTodo, href: '/dashboard/tasks', tone: 'from-sky-500/15 text-sky-500' },
    { label: 'Completed tasks', value: doneTasks, sub: 'all time', icon: CheckCircle, href: '/dashboard/tasks', tone: 'from-green-500/15 text-green-500' },
    { label: 'Running loops', value: runningLoops, sub: `${loops.length} in total`, icon: RefreshCw, href: '/dashboard/loops', tone: 'from-violet-500/15 text-violet-500' },
    { label: 'Spend this month', value: `£${monthlySpend.toFixed(2)}`, sub: 'estimated AI cost', icon: Wallet, href: '/dashboard/usage', tone: 'from-orange-500/15 text-orange-500' },
  ];

  const alerts = [
    pendingApprovals > 0 && { text: `${pendingApprovals} approval${pendingApprovals > 1 ? 's' : ''} waiting for you`, href: '/dashboard/approvals', icon: Shield },
    pendingInstructions > 0 && { text: `${pendingInstructions} action${pendingInstructions > 1 ? 's' : ''} need you`, href: '/dashboard/action-needed', icon: Lightbulb },
    failedRecent.length > 0 && { text: `${failedRecent.length} job${failedRecent.length > 1 ? 's' : ''} failed in the last 24 hours`, href: '/dashboard/live', icon: XCircle },
    stuckTasks > 0 && { text: `${stuckTasks} task${stuckTasks > 1 ? 's' : ''} paused or awaiting review`, href: '/dashboard/tasks', icon: Clock },
  ].filter(Boolean) as { text: string; href: string; icon: any }[];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <FadeIn>
        <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" /><span className="relative inline-flex h-2 w-2 rounded-full bg-primary" /></span>
              Live · updates automatically
            </span>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mt-3"><span className="text-primary">Command</span> Centre</h1>
            <p className="text-sm text-muted-foreground mt-1">Your AI workforce and business operations at a glance</p>
          </div>
          <div className="flex gap-2">
            <Link href="/dashboard/chat" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-md shadow-primary/25 hover:opacity-90 transition">Brief the Overseer <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/dashboard/live" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent transition">Live work</Link>
          </div>
        </div>
      </FadeIn>

      <Stagger staggerDelay={0.04}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {stats.map((s) => (
            <StaggerItem key={s.label}>
              <Link href={s.href}>
                <Card variant="interactive" className="cursor-pointer h-full">
                  <CardContent className="p-4">
                    <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br to-transparent ${s.tone}`}><s.icon className="h-4 w-4" /></div>
                    <p className="text-2xl font-bold font-display mt-3">{s.value}</p>
                    <p className="text-sm font-medium">{s.label}</p>
                    <p className="text-xs text-muted-foreground">{s.sub}</p>
                  </CardContent>
                </Card>
              </Link>
            </StaggerItem>
          ))}
        </div>
      </Stagger>

      <div className="grid lg:grid-cols-3 gap-4">
        <FadeIn className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2"><Activity className="h-4 w-4 text-primary" />Live activity</CardTitle>
              <Link href="/dashboard/live" className="text-xs text-primary hover:underline">Open Live Work</Link>
            </CardHeader>
            <CardContent>
              {jobs.length === 0 ? <p className="text-sm text-muted-foreground">No agent activity yet. Brief the Overseer to get your team working.</p> : (
                <ul className="space-y-1 max-h-80 overflow-y-auto pr-1">
                  {jobs.slice(0, 15).map((j: any) => (
                    <li key={j.id} className="flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-accent/60 transition-colors">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${j.status === 'RUNNING' ? 'bg-sky-500 animate-pulse' : j.status === 'FAILED' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm truncate"><span className="font-medium">{j.agentName || 'System'}</span> <span className="text-muted-foreground">· {j.title}</span></p>
                        <p className="text-xs text-muted-foreground">{j.status === 'RUNNING' ? 'Working' : j.status === 'FAILED' ? 'Failed' : 'Finished'} · {ago(j.updatedAt)}</p>
                      </div>
                      <Badge variant="outline" className="text-[10px] shrink-0 rounded-full">{String(j.kind ?? '').toLowerCase()}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </FadeIn>
        <FadeIn>
          <Card className="h-full">
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" />Alerts</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {alerts.length === 0 ? <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> All clear</p> :
                alerts.map((a) => (
                  <Link key={a.text} href={a.href} className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm hover:bg-amber-500/10 transition-colors">
                    <a.icon className="h-4 w-4 text-amber-500 shrink-0" /><span className="flex-1">{a.text}</span><ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                ))}
              {activeBiz && (
                <div className="mt-3 rounded-xl bg-accent/60 p-3">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5" />Active business</p>
                  <p className="font-semibold text-sm mt-1">{activeBiz.name}</p>
                  {activeBiz.description && <p className="text-xs text-muted-foreground line-clamp-2">{activeBiz.description}</p>}
                  <Badge variant="secondary" className="mt-2 rounded-full">{activeBiz.stage}</Badge>
                </div>
              )}
            </CardContent>
          </Card>
        </FadeIn>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <FadeIn>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Shield className="h-4 w-4 text-amber-500" />Pending Approvals</CardTitle></CardHeader>
            <CardContent>
              {pendingApprovals === 0 ? <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> All clear</p> :
                approvals.filter((a: any) => a?.status === 'PENDING').slice(0, 3).map((a: any) => (
                  <Link key={a.id} href="/dashboard/approvals" className="flex items-center gap-2 py-2 border-b border-border/60 last:border-0">
                    <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                    <span className="text-sm truncate">{a.title}</span>
                    <Badge variant="outline" className="ml-auto text-xs shrink-0 rounded-full">{a.agentName}</Badge>
                  </Link>
                ))}
            </CardContent>
          </Card>
        </FadeIn>
        <FadeIn>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Lightbulb className="h-4 w-4 text-yellow-500" />Actions Needed</CardTitle></CardHeader>
            <CardContent>
              {pendingInstructions === 0 ? <p className="text-sm text-muted-foreground flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Nothing pending</p> :
                instructions.filter((i: any) => !i?.isDone).slice(0, 3).map((i: any) => (
                  <Link key={i.id} href="/dashboard/instructions" className="flex items-center gap-2 py-2 border-b border-border/60 last:border-0">
                    <Clock className="h-3 w-3 text-yellow-500 shrink-0" />
                    <span className="text-sm truncate">{i.title}</span>
                  </Link>
                ))}
            </CardContent>
          </Card>
        </FadeIn>
      </div>

      <FadeIn>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><ListTodo className="h-4 w-4 text-green-500" />Recent Tasks</CardTitle></CardHeader>
          <CardContent>
            {tasks.length === 0 ? <p className="text-sm text-muted-foreground">No tasks yet</p> :
              tasks.slice(0, 5).map((t: any) => (
                <Link key={t.id} href="/dashboard/tasks" className="flex items-center gap-2 py-2 border-b border-border/60 last:border-0">
                  <CircleDot className={`h-3 w-3 shrink-0 ${t.status === 'DONE' ? 'text-green-500' : t.status === 'IN_PROGRESS' ? 'text-sky-500' : 'text-muted-foreground'}`} />
                  <span className="text-sm flex-1 truncate">{t.title}</span>
                  <Badge variant={t.status === 'DONE' ? 'default' : 'secondary'} className="text-xs rounded-full">{String(t.status ?? '').replace(/_/g, ' ')}</Badge>
                </Link>
              ))}
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  );
}
