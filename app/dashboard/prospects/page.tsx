'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Crosshair, Download, Copy, Loader2, ExternalLink, Info, Wand2, Workflow } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

const REGIONS = [
  { key: 'uk', label: 'United Kingdom' }, { key: 'ireland', label: 'Ireland' }, { key: 'usa', label: 'United States' }, { key: 'canada', label: 'Canada' },
  { key: 'australia', label: 'Australia' }, { key: 'newzealand', label: 'New Zealand' }, { key: 'europe', label: 'Rest of Europe' },
];
const ENGLISH = ['uk', 'ireland', 'usa', 'canada', 'australia', 'newzealand'];
const AUDIENCES = [
  { key: 'business', label: 'Small businesses' }, { key: 'freelancer', label: 'Freelancers & sole traders' }, { key: 'ai', label: 'Interested in AI' },
];
const AUDIENCE_TEXT: Record<string, string> = { business: 'small businesses', freelancer: 'freelancers and sole traders', ai: 'businesses interested in AI and automation' };
type P = { email: string; company: string; url: string; kind?: string; country?: string; aiInterest?: boolean; note?: string };

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={`px-3 py-2 rounded-full text-sm border transition ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/40 border-border text-muted-foreground hover:text-foreground'}`}>{label}</button>;
}

export default function ProspectsPage() {
  const [regions, setRegions] = useState<string[]>(ENGLISH);
  const [audiences, setAudiences] = useState<string[]>(['business', 'freelancer', 'ai']);
  const [extra, setExtra] = useState('');
  const [limit, setLimit] = useState(25);
  const [aiOnly, setAiOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<P[]>([]);
  const [info, setInfo] = useState('');
  const router = useRouter();
  const [brief, setBrief] = useState('');
  const [sender, setSender] = useState('');
  const [schedule, setSchedule] = useState('MANUAL');
  const [making, setMaking] = useState('');
  const toggle = (arr: string[], set: (v: string[]) => void, k: string) => set(arr.includes(k) ? arr.filter(x => x !== k) : [...arr, k]);

  const run = async () => {
    setBusy(true); setInfo('');
    try {
      const r = await fetch('/api/prospects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ regions, audiences, extra, limit, aiOnly }) });
      const j = await r.json();
      if (!r.ok) { toast.error(j.error || 'Search failed'); return; }
      setList(prev => { const seen = new Set(prev.map(p => p.email)); return [...prev, ...j.list.filter((p: P) => !seen.has(p.email))]; });
      setInfo(`Found ${j.list.length} new contacts after checking ${j.checked} websites.`);
      if (!j.list.length) toast.message('No contacts this time — try again or widen the choices.');
    } catch (e) { console.error(e); toast.error('Search failed — check your connection'); }
    finally { setBusy(false); }
  };

  const outreach = async (mode: 'these' | 'auto') => {
    if (brief.trim().length < 10) { toast.error('Write a short brief first: what you offer, the tone and what you want them to do.'); return; }
    setMaking(mode);
    try {
      const audience = [...audiences.map(a => AUDIENCE_TEXT[a]).filter(Boolean), extra.trim()].filter(Boolean).join(', ') || 'small businesses';
      const body: any = { action: 'createOutreach', instructions: brief.trim(), sender: sender.trim() || undefined, area: regions.join(', ') || 'english-speaking', audience, limit, aiOnly, run: true };
      if (mode === 'these') { body.prospects = list; body.name = `Bespoke emails — ${list.length} found contacts`; }
      else if (schedule !== 'MANUAL') { body.trigger = 'SCHEDULE'; body.scheduleEvery = schedule; }
      const r = await fetch('/api/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok || !j.id) { toast.error(j.error || 'Could not create the automation'); return; }
      toast.success('Automation started — bespoke emails will appear in your Approvals');
      router.push('/dashboard/automations/' + j.id);
    } catch (e) { console.error(e); toast.error('Could not create the automation — check your connection'); }
    finally { setMaking(''); }
  };

  const csv = () => {
    const esc = (s: any) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = [['company', 'email', 'website', 'type', 'country', 'mentions_ai', 'note'], ...list.map(p => [p.company, p.email, p.url, p.kind, p.country, p.aiInterest ? 'yes' : 'no', p.note])];
    const url = URL.createObjectURL(new Blob([rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'prospects.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(list.map(p => p.email).join(', ')); toast.success('Emails copied'); } catch { toast.error('Could not copy'); } };

  return (
    <div className="space-y-5 max-w-4xl mx-auto w-full">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Crosshair className="h-5 w-5 text-primary" />Prospect Finder</h1>
        <p className="text-sm text-muted-foreground">Finds small businesses, freelancers and people into AI, and keeps only contact emails they publish on their own websites. Nothing is guessed and nothing is sent from here. It's free to run: it uses public web search plus a small amount of AI.</p>
      </FadeIn>

      <Card><CardContent className="p-5 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">Where</p>
            <button className="text-xs text-primary" onClick={() => setRegions(ENGLISH)}>All English-speaking</button></div>
          <div className="flex flex-wrap gap-2">{REGIONS.map(r => <Chip key={r.key} on={regions.includes(r.key)} label={r.label} onClick={() => toggle(regions, setRegions, r.key)} />)}</div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Who</p>
          <div className="flex flex-wrap gap-2">{AUDIENCES.map(a => <Chip key={a.key} on={audiences.includes(a.key)} label={a.label} onClick={() => toggle(audiences, setAudiences, a.key)} />)}</div>
          <Input value={extra} onChange={e => setExtra(e.target.value)} placeholder="Optional: a specific type, e.g. wedding photographers, estate agents" className="mt-2" />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="text-sm flex items-center gap-2">How many
            <select value={limit} onChange={e => setLimit(Number(e.target.value))} className="bg-background border border-border rounded-md px-2 py-1.5 text-sm">
              {[10, 25, 50].map(n => <option key={n} value={n}>{n}</option>)}
            </select></label>
          <label className="text-sm flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={aiOnly} onChange={e => setAiOnly(e.target.checked)} />Only ones whose website mentions AI or automation</label>
        </div>
        <Button className="w-full sm:w-auto h-11" disabled={busy} onClick={run}>
          {busy ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Searching (up to 2 minutes)…</> : <><Crosshair className="h-4 w-4 mr-2" />Find contacts</>}
        </Button>
        {info && <p className="text-xs text-muted-foreground">{info}</p>}
      </CardContent></Card>

      <Card className="border-amber-500/30"><CardContent className="p-4 text-xs text-muted-foreground flex gap-2">
        <Info className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
        <span>Rules differ by country. Limited companies in the UK and businesses in the US can usually be emailed if the message is relevant and has an unsubscribe link. Freelancers and sole traders in the UK, EU, Australia, New Zealand and Canada usually need to agree first, so those rows are flagged and are best sent a short opt-in invitation rather than a sales pitch. Every email still goes through your Approvals.</span>
      </CardContent></Card>

      <Card><CardContent className="p-5 space-y-4">
        <div>
          <p className="text-sm font-medium flex items-center gap-2"><Wand2 className="h-4 w-4 text-primary" />Bespoke emails via an automation</p>
          <p className="text-xs text-muted-foreground mt-1">Tell the AI what you're offering. It reads each company's website and writes an email just for them.</p>
        </div>
        <textarea value={brief} onChange={e => setBrief(e.target.value)} rows={4} placeholder="e.g. I build AI command centres that run admin and outreach for small firms. Friendly, short, no hard sell. Ask if they'd like a 10-minute demo." className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm" />
        <div className="flex flex-wrap items-center gap-3">
          <Input value={sender} onChange={e => setSender(e.target.value)} placeholder="Sign-off name (optional)" className="sm:max-w-xs" />
          <label className="text-sm flex items-center gap-2">Repeat
            <select value={schedule} onChange={e => setSchedule(e.target.value)} className="bg-background border border-border rounded-md px-2 py-1.5 text-sm">
              <option value="MANUAL">Run once now</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option>
            </select></label>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          {list.length > 0 && <Button className="h-11" disabled={!!making} onClick={() => outreach('these')}>
            {making === 'these' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Wand2 className="h-4 w-4 mr-2" />}Write bespoke emails for these {list.length} contacts</Button>}
          <Button className="h-11" variant={list.length > 0 ? 'outline' : 'default'} disabled={!!making} onClick={() => outreach('auto')}>
            {making === 'auto' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Workflow className="h-4 w-4 mr-2" />}Create automation (find + write + queue)</Button>
        </div>
        <p className="text-xs text-muted-foreground">Every email is written for that company from its own website and waits in your Approvals — nothing is sent until you approve. You can also just ask the Overseer in chat.</p>
      </CardContent></Card>

      {list.length > 0 && (
        <Card><CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{list.length} contacts</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={copy}><Copy className="h-4 w-4 mr-1" />Copy emails</Button>
              <Button size="sm" variant="outline" onClick={csv}><Download className="h-4 w-4 mr-1" />Download CSV</Button>
              <Button size="sm" variant="ghost" onClick={() => { setList([]); setInfo(''); }}>Clear</Button>
            </div>
          </div>
          <div className="divide-y divide-border">
            {list.map(p => (
              <div key={p.email} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{p.company}</p>
                  <p className="text-xs text-muted-foreground break-all">{p.email}</p>
                  {p.note && <p className="text-[11px] text-amber-500 mt-1">{p.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Badge variant="outline" className="text-[10px]">{p.kind === 'freelancer' ? 'Freelancer' : 'Business'}</Badge>
                  {p.country && <Badge variant="outline" className="text-[10px]">{p.country}</Badge>}
                  {p.aiInterest && <Badge className="text-[10px] bg-sky-600 text-white">Mentions AI</Badge>}
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-primary p-1" aria-label={`Open ${p.company} website`}><ExternalLink className="h-4 w-4" /></a>
                </div>
              </div>
            ))}
          </div>
        </CardContent></Card>
      )}
    </div>
  );
}
