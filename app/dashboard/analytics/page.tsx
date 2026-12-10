'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LineChart, Users, Eye, UserPlus, Mail, CreditCard, Download, Send, Lock } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';

const fmtDate = (d: string) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${v}%`);
const STATUS: Record<string, string> = { PENDING: 'text-amber-400', SENDING: 'text-blue-400', SENT: 'text-emerald-400', FAILED: 'text-red-400', REJECTED: 'text-muted-foreground' };

function Tally({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No data yet</p>}
        {rows.map(r => (
          <div key={r.label} className="text-sm">
            <div className="flex justify-between gap-2"><span className="truncate">{r.label}</span><span className="font-mono text-xs">{r.count}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} /></div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/analytics?days=${days}`)
      .then(async r => { if (r.status === 403) { setDenied(true); return null; } return r.ok ? r.json() : null; })
      .then(d => d && setData(d))
      .catch(e => console.error(e))
      .finally(() => setLoading(false));
  }, [days]);

  const downloadCsv = () => {
    const a = document.createElement('a');
    a.href = '/api/analytics?csv=subscribers';
    a.download = 'mailing-list.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  if (denied) return <Card className="max-w-lg mx-auto mt-10"><CardContent className="p-8 text-center"><Lock className="h-6 w-6 mx-auto mb-3 text-muted-foreground" /><p className="font-semibold">Owner only</p><p className="text-sm text-muted-foreground mt-1">Site analytics are visible to the site owner.</p></CardContent></Card>;
  if (loading && !data) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  const s = data?.stats;
  if (!s) return <p className="text-sm text-muted-foreground">Could not load analytics.</p>;
  const maxDay = Math.max(1, ...s.daily.map((d: any) => d.visitors));

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><LineChart className="h-5 w-5 text-primary" />Site Analytics</h1>
            <p className="text-sm text-muted-foreground">Real visitors, signups, trials and paid members on aicommandhub.site. Your own signed-in visits and test accounts are excluded.</p>
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {[7, 30, 90].map(d => (
              <button key={d} onClick={() => setDays(d)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${days === d ? 'bg-background shadow text-foreground' : 'text-muted-foreground'}`}>{d} days</button>
            ))}
          </div>
        </div>
      </FadeIn>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Unique visitors', value: s.visitors, sub: `${s.views} page views`, icon: Users, color: 'text-blue-500' },
          { label: 'New signups', value: s.signups, sub: `${pct(s.visitorToSignup)} of visitors`, icon: UserPlus, color: 'text-emerald-500' },
          { label: 'New subscribers', value: s.subsNew, sub: `${s.subsTotal} on list · ${pct(s.visitorToSubscriber)}`, icon: Mail, color: 'text-purple-500' },
          { label: 'Paying members', value: s.paid + s.lifetime, sub: `${s.paid} subs · ${s.lifetime} lifetime`, icon: CreditCard, color: 'text-amber-500' },
        ].map(c => (
          <Card key={c.label}><CardContent className="p-4">
            <c.icon className={`h-4 w-4 ${c.color} mb-2`} />
            <p className="text-xl font-bold font-mono">{c.value}</p>
            <p className="text-xs text-muted-foreground">{c.label}</p>
            <p className="text-xs text-muted-foreground">{c.sub}</p>
          </CardContent></Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">All accounts (all time)</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
          {[['Accounts', s.usersTotal], ['Trials active', s.trialsActive], ['Trials ended unpaid', s.trialsEnded], ['Paying', s.paid], ['Signup → paid', pct(s.signupToPaid)]].map(([l, v]) => (
            <div key={l as string}><p className="font-mono text-lg font-bold">{v as any}</p><p className="text-xs text-muted-foreground">{l as string}</p></div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Eye className="h-4 w-4" />Daily visitors</CardTitle></CardHeader>
        <CardContent>
          <div className="flex h-32 items-end gap-[2px]">
            {s.daily.map((d: any) => (
              <div key={d.date} className="group relative flex-1 h-full flex items-end" title={`${d.date}: ${d.visitors} visitors, ${d.views} views, ${d.signups} signups`}>
                <div className="w-full rounded-t bg-primary/70 group-hover:bg-primary" style={{ height: `${Math.max(d.visitors ? 4 : 1, (d.visitors / maxDay) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>{s.daily[0]?.date}</span><span>{s.daily[s.daily.length - 1]?.date}</span></div>
          {s.views === 0 && <p className="mt-3 text-xs text-muted-foreground">Tracking started with this update, so figures build up from now.</p>}
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-3">
        <Tally title="Top pages" rows={s.topPages} />
        <Tally title="Top sources" rows={s.topSources} />
        <Tally title="Devices" rows={s.devices} />
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Recent signups</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {s.recentSignups.length === 0 && <p className="text-sm text-muted-foreground">No signups in this period.</p>}
          {s.recentSignups.map((u: any) => (
            <div key={u.email} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{u.name ? `${u.name} · ` : ''}<span className="text-muted-foreground">{u.email}</span></span>
              <span className="shrink-0 text-xs"><span className="rounded bg-muted px-2 py-0.5">{u.state}</span> <span className="text-muted-foreground">{fmtDate(u.createdAt)}</span></span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2"><Mail className="h-4 w-4" />Mailing list ({s.subsTotal} subscribed)</CardTitle>
          <Button size="sm" variant="outline" onClick={downloadCsv}><Download className="h-3.5 w-3.5 mr-1" />CSV</Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">Captured by the form on the home page. The CSV includes a personal unsubscribe link for each person — include it in any newsletter you send.</p>
          {data.subscribers.length === 0 && <p className="text-sm text-muted-foreground">No subscribers yet.</p>}
          {data.subscribers.map((x: any) => (
            <div key={x.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{x.email}</span>
              <span className={`shrink-0 text-xs ${x.status === 'SUBSCRIBED' ? 'text-emerald-400' : 'text-muted-foreground'}`}>{x.status === 'SUBSCRIBED' ? 'subscribed' : 'unsubscribed'} · {fmtDate(x.createdAt)}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Send className="h-4 w-4" />Emails from your Gmail</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">Agents can draft emails to addresses they find. Each one waits in <Link href="/dashboard/approvals" className="underline">Approvals</Link> and is sent from your Gmail only when you approve it.</p>
          {data.emails.length === 0 && <p className="text-sm text-muted-foreground">No emails requested yet.</p>}
          {data.emails.map((e: any) => (
            <div key={e.id} className="text-sm">
              <div className="flex items-center justify-between gap-2"><span className="truncate">{e.to} — {e.subject}</span><span className={`shrink-0 text-xs font-medium ${STATUS[e.status] ?? ''}`}>{e.status === 'PENDING' ? 'awaiting approval' : e.status.toLowerCase()}</span></div>
              <p className="text-xs text-muted-foreground">{e.agentName} · {fmtDate(e.sentAt ?? e.createdAt)}{e.error ? ` · ${e.error}` : ''}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
