'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { ClipboardList, Newspaper, Users, Wrench, Cpu, AlertTriangle, Check, Plug, RefreshCw, ExternalLink } from 'lucide-react';
import { SimpleTabs } from '@/components/ui/simple-tabs';
import { ApiConnections } from '@/components/automations/api-connections';

function useHub() {
  const [d, setD] = useState<any>(null);
  const load = useCallback(() => fetch('/api/hub').then(r => r.json()).then(setD).catch(e => console.error(e)), []);
  useEffect(() => { load(); }, [load]);
  const act = async (body: any, ok?: string) => {
    const r = await fetch('/api/hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { toast.error(j.error ?? 'Something went wrong'); return false; }
    if (ok) toast.success(ok);
    await load();
    return true;
  };
  return { d, act, load };
}

const Spinner = () => <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
const Head = ({ icon: I, title, sub }: any) => (
  <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><I className="h-5 w-5 text-primary" />{title}</h1><p className="text-sm text-muted-foreground">{sub}</p></div>
);
const sel = 'w-full p-2 rounded-lg border bg-background text-foreground text-sm';
const fmt = (s: string) => new Date(s).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });

export function toolsNeedingSetup(d: any) {
  const connected = new Set<string>(d.prefs.connectedTools);
  const used = new Map<string, string[]>();
  for (const a of d.agents) for (const t of a.tools) if (!connected.has(t)) used.set(t, [...(used.get(t) ?? []), a.name]);
  return d.tools.filter((t: any) => used.has(t.id) && t.category !== 'Built-in').map((t: any) => ({ ...t, agents: used.get(t.id) }));
}

export function ApprovalHideSetting() {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => { fetch('/api/hub').then(r => r.json()).then(d => setH(d.prefs?.approvalHideAfterHours ?? 0)).catch(e => console.error(e)); }, []);
  if (h === null) return null;
  const save = async (v: number) => {
    setH(v);
    const r = await fetch('/api/hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'hideAfter', hours: v }) });
    if (r.ok) { toast.success('Saved'); window.location.reload(); } else toast.error('Could not save');
  };
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground mt-2">Auto-hide approved/rejected items after
      <select className="p-1.5 rounded-lg border bg-background text-foreground text-xs" value={h} onChange={e => save(Number(e.target.value))}>
        <option value={0}>Never</option><option value={24}>24 hours</option><option value={48}>48 hours</option><option value={168}>7 days</option>
      </select>
    </label>
  );
}

export function BlackboardView() {
  const { d, act } = useHub();
  const [post, setPost] = useState({ agentName: 'You', title: '', content: '' });
  const [req, setReq] = useState<any>(null);
  if (!d) return <Spinner />;
  const names: string[] = d.agents.map((a: any) => a.name);
  return (
    <div className="space-y-4 max-w-4xl mx-auto w-full">
      <Head icon={Users} title="Blackboard" sub="Shared workspace: every task and loop result is posted here automatically, and agents read the latest posts before they work." />
      {d.collabs.length > 0 && <Card><CardContent className="p-4 space-y-3">
        <h2 className="font-semibold text-sm">Collab requests</h2>
        {d.collabs.map((c: any) => (
          <div key={c.id} className="rounded-lg bg-muted/40 p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center gap-2"><b>{c.fromAgent}</b> wants to use <b>{c.toAgent}</b>&apos;s findings <Badge variant="outline">{c.status}</Badge></div>
            <p className="text-muted-foreground">{c.message}</p>
            {c.status === 'PENDING' && <div className="flex gap-2"><Button size="sm" onClick={() => act({ action: 'collabDecide', id: c.id, status: 'ACCEPTED' }, 'Accepted — saved to memory')}>Allow</Button><Button size="sm" variant="outline" onClick={() => act({ action: 'collabDecide', id: c.id, status: 'DECLINED' }, 'Declined')}>Decline</Button></div>}
          </div>
        ))}
      </CardContent></Card>}
      <Card><CardContent className="p-4 space-y-2">
        <h2 className="font-semibold text-sm">Add a note to the Blackboard</h2>
        <select className={sel} value={post.agentName} onChange={e => setPost({ ...post, agentName: e.target.value })}><option>You</option>{names.map(n => <option key={n}>{n}</option>)}</select>
        <Input placeholder="Title" value={post.title} onChange={e => setPost({ ...post, title: e.target.value })} />
        <Textarea placeholder="What should every agent know?" value={post.content} onChange={e => setPost({ ...post, content: e.target.value })} />
        <Button size="sm" onClick={async () => { if (await act({ action: 'post', ...post }, 'Posted')) setPost({ agentName: 'You', title: '', content: '' }); }}>Post</Button>
      </CardContent></Card>
      {d.posts.length === 0 && <p className="text-sm text-muted-foreground">Nothing posted yet. Run a task or loop and its output will appear here.</p>}
      {d.posts.map((p: any) => (
        <Card key={p.id}><CardContent className="p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm"><b>{p.title}</b><Badge variant="outline">{p.sourceType}</Badge><span className="text-xs text-muted-foreground">{p.agentName} · {fmt(p.createdAt)}</span></div>
          <p className="text-sm text-muted-foreground whitespace-pre-wrap line-clamp-6">{p.content}</p>
          {req?.postId === p.id ? (
            <div className="space-y-2 rounded-lg bg-muted/40 p-3">
              <div className="grid grid-cols-2 gap-2">
                <select className={sel} value={req.fromAgent} onChange={e => setReq({ ...req, fromAgent: e.target.value })}><option value="">Requesting agent…</option>{names.map(n => <option key={n}>{n}</option>)}</select>
                <select className={sel} value={req.toAgent} onChange={e => setReq({ ...req, toAgent: e.target.value })}>{names.map(n => <option key={n}>{n}</option>)}</select>
              </div>
              <Input value={req.message} onChange={e => setReq({ ...req, message: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" onClick={async () => { if (await act({ action: 'collab', ...req }, 'Collab request sent')) setReq(null); }}>Send request</Button><Button size="sm" variant="ghost" onClick={() => setReq(null)}>Cancel</Button></div>
            </div>
          ) : <Button size="sm" variant="outline" onClick={() => setReq({ postId: p.id, fromAgent: '', toAgent: names.includes(p.agentName) ? p.agentName : names[0] ?? '', message: `Requesting permission to use the findings from "${p.title}".` })}>Request to use</Button>}
        </CardContent></Card>
      ))}
    </div>
  );
}

export function BriefingView() {
  const { d, load } = useHub();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!d) return <Spinner />;
  const run = async () => {
    setBusy(true); setErr('');
    try {
      setTimeout(() => window.dispatchEvent(new Event('live-work-changed')), 800);
      const r = await fetch('/api/hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'briefing' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error ?? `Briefing failed (${r.status})`); console.error('Briefing failed', j); }
      else { toast.success('Overseer review complete'); await load(); }
    } catch (e: any) { setErr(e?.message ?? 'Network error'); console.error(e); }
    setBusy(false);
  };
  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      <Head icon={Newspaper} title="Overseer Briefing" sub="The Overseer reviews every task, loop and output, decides what to do and runs the next work itself, then tells you what's happening. Only keys and money matters come to you." />
      <Button disabled={busy} onClick={run}>{busy ? 'Overseer is reviewing and acting… (can take a minute or two)' : 'Run Overseer review & briefing'}</Button>
      {err && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400"><b>The briefing couldn&apos;t run:</b> {err}{/OpenRouter/.test(err) && <> <Link href="/dashboard/tools" className="underline">Open Tool Hub</Link></>}</div>}
      {d.briefing ? <Card><CardContent className="p-5 space-y-2">
        <p className="text-xs text-muted-foreground">Generated {fmt(d.briefing.createdAt)}</p>
        <div className="text-sm whitespace-pre-wrap leading-relaxed">{d.briefing.content.replace(/^## (.*)$/gm, '▸ $1')}</div>
      </CardContent></Card> : !err && <p className="text-sm text-muted-foreground">No briefing yet — press the button above.</p>}
    </div>
  );
}

function KeyBox({ t, saved, act }: { t: any; saved?: { last4: string }; act: (b: any, ok?: string) => Promise<boolean> }) {
  const [v, setV] = useState('');
  return (
    <div className="space-y-1.5">
      {saved && <p className="text-xs text-emerald-500">Key saved ••••{saved.last4}</p>}
      <div className="flex gap-2">
        <Input type="password" autoComplete="off" className="h-8 text-xs" placeholder={saved ? 'Paste a new key to replace it' : 'Paste API key / secret key'} value={v} onChange={e => setV(e.target.value)} />
        <Button size="sm" className="h-8 text-xs" disabled={!v.trim()} onClick={async () => { if (await act({ action: 'saveKey', toolId: t.id, value: v }, `${t.name} key saved securely`)) setV(''); }}>Save key</Button>
      </div>
      {saved && <button className="text-xs text-red-400" onClick={() => act({ action: 'deleteKey', toolId: t.id }, 'Key removed')}>Remove key</button>}
    </div>
  );
}

const CONNECT_URL = 'https://apps.abacus.ai/chatllm/admin/connectors-list';
const AVATAR = ['bg-red-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500', 'bg-pink-500', 'bg-cyan-500', 'bg-orange-500'];

function ConnectorsSection() {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'browse' | 'connected'>('browse');
  const [q, setQ] = useState('');
  const load = useCallback(async (refresh = false, silent = false) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/connectors${refresh ? '?refresh=1' : ''}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Could not load connections');
      setData(j);
      if (refresh && !silent) toast.success('Connection status refreshed');
      return j;
    } catch (e: any) { console.error(e); if (!silent) toast.error(e?.message ?? 'Could not load connections'); return null; }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // The sign-in itself runs on Abacus's own pages, and Abacus decides where it lands afterwards (its own app/site) — this website
  // can't change that. So we keep this page open, watch for the user coming back (tab focus / popup closed) and re-check automatically.
  const [awaiting, setAwaiting] = useState<any>(null);
  const [pending, setPending] = useState<any>(null);
  const popupRef = useRef<Window | null>(null);
  const recheck = useCallback(async (c: any) => {
    const j = await load(true, true);
    const ok = (j?.status ?? []).some((s: any) => s.id === c.id && s.state === 'connected');
    if (ok) { toast.success(`${c.name} is connected — your agents can use it now`); setAwaiting(null); setPending(null); }
    return ok;
  }, [load]);
  useEffect(() => {
    const c = awaiting ?? pending;
    if (!c) return;
    const onBack = () => { if (document.visibilityState === 'visible') recheck(c); };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    const t = setInterval(() => {
      const p = popupRef.current;
      if (p && p.closed) { popupRef.current = null; recheck(c); }
    }, 1000);
    return () => { document.removeEventListener('visibilitychange', onBack); window.removeEventListener('focus', onBack); clearInterval(t); };
  }, [awaiting, pending, recheck]);
  const st = new Map<string, string>((data?.status ?? []).map((s: any) => [s.id, s.state]));
  const all = (data?.connectors ?? []) as any[];
  const nConnected = all.filter(c => st.get(c.id) === 'connected').length;
  const list = all.filter(c => (tab === 'browse' || st.get(c.id) === 'connected') && (c.name + c.category + c.desc).toLowerCase().includes(q.toLowerCase()));
  // On phones, the Abacus sign-in (OAuth) hands control back to the installed Abacus app part-way through, so the browser route
  // can't finish there. The reliable phone route is asking for the connection inside the Abacus app chat, which shows a native sign-in card.
  const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const openBrowser = () => {
    if (/Android/i.test(navigator.userAgent || '')) {
      const path = CONNECT_URL.replace(/^https:\/\//, '');
      window.location.href = `intent://${path}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(CONNECT_URL)};end`;
    } else {
      const w = Math.min(560, window.screen.width), h = Math.min(800, window.screen.height);
      const popup = window.open(CONNECT_URL, 'ach-connect', `width=${w},height=${h},left=${Math.max(0, (window.screen.width - w) / 2)},top=${Math.max(0, (window.screen.height - h) / 2)}`);
      popupRef.current = popup;
      if (!popup) window.open(CONNECT_URL, '_blank', 'noopener');
    }
  };
  const connect = (c: any) => {
    if (isPhone()) { setPending(c); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setAwaiting(c);
    openBrowser();
    toast.info(`Find ${c.name} in the window that opened, sign in, then just close that window — this page checks automatically.`);
  };
  const copy = async (text: string, ok: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(ok); }
    catch (e) { console.error(e); toast.error('Could not copy — please type it instead'); }
  };
  const request = (c: any) => `Connect my ${c.name} account`;
  return (
    <Card><CardContent className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display font-semibold flex items-center gap-2"><Plug className="h-4 w-4 text-primary" />One-click connections</h2>
        <Badge variant="outline" className="text-[10px]">No API key needed</Badge>
        <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" disabled={busy} onClick={() => load(true)}><RefreshCw className={`h-3 w-3 mr-1 ${busy ? 'animate-spin' : ''}`} />Check again</Button>
      </div>
      <p className="text-xs text-muted-foreground">Press <b>Connect</b>, sign in with your Gmail / Google or Microsoft account and approve access — that's it. Your agents can then use the connected account. Sending, posting, payments and customer contact still always go through your Approvals.</p>
      {awaiting && !pending && (
        <div className="rounded-xl border border-primary/40 bg-primary/10 p-3 space-y-2">
          <div className="flex items-center gap-2"><RefreshCw className={`h-4 w-4 text-primary ${busy ? 'animate-spin' : ''}`} /><span className="text-sm font-semibold">Waiting for {awaiting.name}…</span>
            <button className="ml-auto text-xs text-muted-foreground underline" onClick={() => setAwaiting(null)}>Cancel</button></div>
          <p className="text-xs text-muted-foreground">Sign in on the Abacus window that opened. When it finishes it stays on Abacus — that&apos;s normal. Just close that window or switch back to this tab and this page will confirm {awaiting.name} automatically.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="h-8 text-xs" disabled={busy} onClick={async () => { if (!(await recheck(awaiting))) toast.info(`${awaiting.name} isn't showing as connected yet — finish signing in, then try again.`); }}>I&apos;ve signed in — check now</Button>
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={openBrowser}>Open the sign-in window again<ExternalLink className="h-3 w-3 ml-1" /></Button>
          </div>
        </div>
      )}
      {pending && (
        <div className="rounded-xl border border-primary/40 bg-primary/10 p-3 space-y-2">
          <div className="flex items-center gap-2"><Plug className="h-4 w-4 text-primary" /><span className="text-sm font-semibold">Connect {pending.name} from your phone</span>
            <button className="ml-auto text-xs text-muted-foreground underline" onClick={() => setPending(null)}>Close</button></div>
          <p className="text-xs text-muted-foreground">On phones, the sign-in page sends you back into the Abacus app before it finishes, so do it inside the Abacus app instead. It takes about 30 seconds:</p>
          <ol className="text-xs space-y-1 list-decimal pl-4">
            <li>Tap <b>Copy request</b> below.</li>
            <li>Open the <b>Abacus app</b>, go to any chat, paste it and send.</li>
            <li>A <b>sign-in card</b> appears in that chat — tap it and sign in with your account.</li>
            <li>Afterwards the Abacus app stays open — that&apos;s normal. Just switch back to this website; it checks automatically and {pending.name} will show as Connected.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="h-8 text-xs" onClick={() => copy(request(pending), `Copied: “${request(pending)}” — now paste it in the Abacus app chat`)}>Copy request</Button>
            <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => load(true)}><RefreshCw className={`h-3 w-3 mr-1 ${busy ? 'animate-spin' : ''}`} />Check again</Button>
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={openBrowser}>Try the browser page anyway<ExternalLink className="h-3 w-3 ml-1" /></Button>
          </div>
        </div>
      )}
      {data && !data.owner ? <p className="text-sm rounded-lg bg-muted p-3">One-click connections use the workspace owner's accounts, so only the owner can manage them.</p> : <>
        <div className="flex gap-1 border-b">
          {(['browse', 'connected'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 text-sm -mb-px border-b-2 ${tab === t ? 'border-primary text-foreground font-medium' : 'border-transparent text-muted-foreground'}`}>{t === 'browse' ? `Browse (${all.length})` : `Connected (${nConnected})`}</button>
          ))}
        </div>
        <Input placeholder="Search connections…" value={q} onChange={e => setQ(e.target.value)} />
        {!data ? <Spinner /> : list.length === 0 ? <p className="text-sm text-muted-foreground">{tab === 'connected' ? 'Nothing connected yet — press Connect on any card.' : 'No matches.'}</p> :
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c, i) => {
              const s = st.get(c.id);
              return (
                <div key={c.id} className="flex items-start gap-3 rounded-xl bg-muted/40 p-3 shadow-sm">
                  <div className={`h-9 w-9 shrink-0 rounded-lg ${AVATAR[(c.name.charCodeAt(0) + i) % AVATAR.length]} text-white font-bold flex items-center justify-center`}>{c.name[0]}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{c.name}</div>
                    <div className="text-xs text-muted-foreground line-clamp-2">{c.desc}</div>
                    <div className="mt-2">
                      {s === 'connected' ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500"><Check className="h-3 w-3" />Connected</span>
                        : <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => connect(c)}>Connect<ExternalLink className="h-3 w-3 ml-1" /></Button>}
                      {s === 'unknown' && <span className="ml-2 text-[10px] text-amber-500">status unclear</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>}
      </>}
    </CardContent></Card>
  );
}

export function ToolHubView() {
  const { d, act } = useHub();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState('apps');
  if (!d) return <Spinner />;
  const connected = new Set<string>(d.prefs.connectedTools);
  const keys = new Map<string, any>((d.keys ?? []).map((k: any) => [k.toolId, k]));
  const tools = d.tools.filter((t: any) => (t.name + t.category).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4 max-w-4xl mx-auto w-full">
      <Head icon={Wrench} title="Tool Hub" sub="Connect accounts in one click, give agents built-in web browsing and terminal access, or paste API keys for other tools. Payments, outreach and publishing still always go through your Approvals." />
      <SimpleTabs value={tab} onChange={setTab} tabs={[
        { value: 'apps', label: 'One-click apps' },
        { value: 'custom', label: 'Custom API' },
        { value: 'keys', label: 'API-key tools', count: d.tools.length },
      ]} />
      {tab === 'apps' && <ConnectorsSection />}
      {tab === 'custom' && <div className="space-y-3">
        <p className="text-sm rounded-lg bg-muted/50 p-3"><b>Connect any website or app that has an API</b> — not just API keys. Pick how it signs in: no sign-in, bearer token, API key (header or URL), username and password, your own secret headers, or OAuth client ID and secret. Secrets are encrypted and never shown to agents; your automations and agents simply use the connection by name.</p>
        <ApiConnections showApps={false} />
      </div>}
      {tab === 'keys' && <>
      <p className="text-xs text-muted-foreground">Built-in tools need no key. For the rest, paste the tool's API key or secret key into its card — keys are encrypted and only the last 4 characters are ever shown.</p>
      {!keys.has('openrouter') && <p className="text-sm rounded-lg bg-amber-500/10 text-amber-500 p-3"><b>Start here:</b> add your OpenRouter key (first card below). It keeps every agent running if the built-in AI credits run out and unlocks 300+ models in the LLM Hub.</p>}
      <Input placeholder="Search tools…" value={q} onChange={e => setQ(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        {tools.map((t: any) => {
          const allowed = d.agents.filter((a: any) => a.tools.includes(t.id));
          const isOn = connected.has(t.id);
          return (
            <Card key={t.id} className={t.id === 'openrouter' ? 'ring-1 ring-primary' : ''}><CardContent className="p-4 space-y-2">
              <div className="flex items-center gap-2"><b className="text-sm">{t.name}</b><Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                {t.category === 'Built-in' ? <span className="ml-auto inline-flex items-center gap-1 text-xs text-emerald-500"><Check className="h-3 w-3" />Ready</span> : <Button size="sm" variant={isOn ? 'default' : 'outline'} className="ml-auto h-7 text-xs" onClick={() => act({ action: 'toolConnect', toolId: t.id, connected: !isOn }, isOn ? 'Marked as not set up' : 'Marked as set up')}>{isOn ? <><Check className="h-3 w-3 mr-1" />Set up</> : 'Mark as set up'}</Button>}</div>
              <p className="text-xs text-muted-foreground">{t.next}</p>
              {t.category !== 'Built-in' && <KeyBox t={t} saved={keys.get(t.id)} act={act} />}
              <button className="text-xs text-primary" onClick={() => setOpen(open === t.id ? null : t.id)}>{allowed.length} agent{allowed.length === 1 ? '' : 's'} allowed · edit permissions</button>
              {open === t.id && <div className="grid grid-cols-2 gap-1">{d.agents.map((a: any) => (
                <label key={a.id} className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={a.tools.includes(t.id)} onChange={e => act({ action: 'agentTool', agentId: a.id, toolId: t.id, allowed: e.target.checked })} />{a.name}</label>
              ))}</div>}
            </CardContent></Card>
          );
        })}
      </div>
      </>}
    </div>
  );
}

export function LlmHubView() {
  const { d, act } = useHub();
  const [or, setOr] = useState<any[] | null>(null);
  const [q, setQ] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [bulk, setBulk] = useState('');
  const [abModel, setAbModel] = useState('route-llm');
  useEffect(() => { fetch('/api/hub?models=openrouter').then(r => r.json()).then(j => setOr(j.models ?? [])).catch(e => { console.error(e); setOr([]); }); }, []);
  const savedAb = (d?.agents ?? []).find((a: any) => a.model?.startsWith('ab:'))?.model as string | undefined;
  useEffect(() => { if (savedAb) setAbModel(savedAb.slice(3)); }, [savedAb]);
  if (!d) return <Spinner />;
  const hasKey = (d.keys ?? []).some((k: any) => k.toolId === 'openrouter');
  const hasAbKey = (d.keys ?? []).some((k: any) => k.toolId === 'abacus-hosted-llm');
  const abId = `ab:${abModel.trim() || 'route-llm'}`;
  const tierDefault: Record<string, string> = { CHEAP: 'GPT-5.4 Nano', STANDARD: 'GPT-5.4 Mini', STRONG: 'Claude Sonnet 5' };
  const price = (n: number) => n === 0 ? 'FREE' : `~£${n < 0.001 ? n.toFixed(5) : n.toFixed(4)}/1k`;
  const list = (or ?? []).filter(m => (!freeOnly || m.free) && (m.name + m.id).toLowerCase().includes(q.toLowerCase()));
  const qwen25 = (or ?? []).filter(m => /qwen-?2\.5/i.test(m.id));
  const shown = list.slice(0, 400);
  const renderOptions = (current?: string | null) => (
    <>
      <optgroup label="Built-in (no key needed)">{d.models.map((m: any) => <option key={m.id} value={m.id}>{m.provider} · {m.label} · ~£{m.costPer1k.toFixed(5)}/1k</option>)}</optgroup>
      {qwen25.length > 0 && <optgroup label={`Qwen 2.5 (via OpenRouter${hasKey ? '' : ' — needs key'})`}>
        {qwen25.map(m => <option key={`q-${m.id}`} value={`or:${m.id}`}>Qwen 2.5 · {m.name} · {price(m.gbpPer1k)}</option>)}
      </optgroup>}
      <optgroup label={`Abacus hosted LLM (your key${hasAbKey ? '' : ' — needs key'})`}>
        {current?.startsWith('ab:') && current !== abId && <option value={current}>Abacus hosted · {current.slice(3)}</option>}
        <option value={abId}>Abacus hosted · {abId.slice(3)}</option>
      </optgroup>
      <optgroup label={`OpenRouter (${list.length} of ${or?.length ?? 0}, cheapest first${hasKey ? '' : ' — needs key'})`}>
        {current?.startsWith('or:') && !shown.some(m => `or:${m.id}` === current) && <option value={current}>{current.slice(3)}</option>}
        {shown.map(m => <option key={m.id} value={`or:${m.id}`}>{m.name} · {price(m.gbpPer1k)}</option>)}
      </optgroup>
    </>
  );
  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      <Head icon={Cpu} title="LLM Hub" sub={`Pick the model each agent uses. ${or ? or.length : '…'} OpenRouter models plus the built-in ones, sorted cheapest first (approx. GBP per 1,000 tokens).`} />
      {!hasKey && <p className="text-sm rounded-lg bg-amber-500/10 text-amber-500 p-3">OpenRouter models need your OpenRouter key. <Link href="/dashboard/tools" className="underline">Add it in Tool Hub</Link> — then any model below can be used.</p>}
      <Card><CardContent className="p-4 space-y-2">
        <div className="flex flex-col sm:flex-row gap-2"><Input placeholder="Search OpenRouter models (e.g. llama, deepseek, gemini, claude)…" value={q} onChange={e => setQ(e.target.value)} />
          <label className="flex items-center gap-1.5 text-xs whitespace-nowrap"><input type="checkbox" checked={freeOnly} onChange={e => setFreeOnly(e.target.checked)} />Free only</label></div>
        <p className="text-xs text-muted-foreground">Search narrows every dropdown on this page.</p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2"><span className="text-xs text-muted-foreground sm:w-1/3">Abacus hosted LLM model name</span>
          <Input placeholder="route-llm" value={abModel} onChange={e => { const v = e.target.value.replace(/\s+/g, ''); setAbModel(v); if (bulk.startsWith('ab:')) setBulk(`ab:${v || 'route-llm'}`); }} /></div>
        {!hasAbKey && <p className="text-xs text-muted-foreground">To use your own Abacus hosted LLM, <Link href="/dashboard/tools" className="underline">paste its API key in Tool Hub → Abacus hosted LLM</Link>, then choose &quot;Abacus hosted&quot; in any dropdown below.</p>}
        <div className="flex flex-col sm:flex-row gap-2">
          <select className={sel} value={bulk} onChange={e => setBulk(e.target.value)}><option value="">Tier defaults (clear overrides)</option>{renderOptions(bulk)}</select>
          <Button size="sm" onClick={() => {
            if (!bulk && !window.confirm('No model is selected in this box. Reset ALL agents to their tier defaults?')) return;
            act({ action: 'bulkModel', model: bulk || null, includeOverseer: true }, bulk ? 'All agents (including the Overseer) now use this model' : 'All agents reset to tier defaults');
          }}>Apply to all agents</Button>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2"><span className="text-xs text-muted-foreground sm:w-1/3">Fallback when built-in credits run out</span>
          <select className={sel} value={d.prefs.fallbackModel ?? ''} onChange={e => act({ action: 'fallbackModel', model: e.target.value || null }, 'Fallback saved')}>
            <option value="">Default (GPT-4o Mini via OpenRouter)</option>
            {d.prefs.fallbackModel && !shown.some(m => `or:${m.id}` === d.prefs.fallbackModel) && <option value={d.prefs.fallbackModel}>{d.prefs.fallbackModel.slice(3)}</option>}
            {shown.map(m => <option key={m.id} value={`or:${m.id}`}>{m.name} · {price(m.gbpPer1k)}</option>)}
          </select></div>
      </CardContent></Card>
      {d.agents.map((a: any) => (
        <Card key={a.id}><CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="sm:w-1/3"><b className="text-sm">{a.name}</b><p className="text-xs text-muted-foreground">{a.role}</p></div>
          <select className={sel} value={a.model ?? ''} onChange={e => act({ action: 'agentModel', agentId: a.id, model: e.target.value || null }, 'Model updated')}>
            <option value="">Tier default ({a.modelTier} · {tierDefault[a.modelTier] ?? 'standard'})</option>
            {renderOptions(a.model)}
          </select>
        </CardContent></Card>
      ))}
    </div>
  );
}

export function ActionNeededView() {
  const { d, act } = useHub();
  if (!d) return <Spinner />;
  const setup = toolsNeedingSetup(d);
  const pendingCollabs = d.collabs.filter((c: any) => c.status === 'PENDING');
  const stuck = d.agents.filter((a: any) => !a.isActive || a.budgetUsed >= a.budgetCap);
  const total = d.approvals.length + d.instructions.length + pendingCollabs.length + setup.length + d.reviews.length + stuck.length;
  const Section = ({ title, children, n }: any) => n ? <Card><CardContent className="p-4 space-y-2"><h2 className="font-semibold text-sm flex items-center gap-2">{title}<Badge>{n}</Badge></h2>{children}</CardContent></Card> : null;
  const Row = ({ href, children }: any) => <Link href={href} className="flex items-start gap-2 text-sm rounded-lg p-2 hover:bg-muted/50"><AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" /><span>{children}</span></Link>;
  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      <Head icon={ClipboardList} title="Needs Your Action" sub={total ? `${total} item${total === 1 ? '' : 's'} waiting on you.` : 'All clear — nothing needs you right now.'} />
      <Section title="Approvals to decide" n={d.approvals.length}>{d.approvals.map((a: any) => <Row key={a.id} href="/dashboard/approvals">{a.title} <span className="text-muted-foreground">({a.category.replace(/_/g, ' ').toLowerCase()}, from {a.agentName})</span></Row>)}</Section>
      <Section title="Instructions to do" n={d.instructions.length}>{d.instructions.map((i: any) => (
        <div key={i.id} className="flex items-center gap-2 text-sm p-2"><input type="checkbox" onChange={() => act({ action: 'instructionDone', id: i.id }, 'Marked done')} /><Link href="/dashboard/instructions" className="hover:underline">{i.title}</Link></div>
      ))}</Section>
      <Section title="Collab requests" n={pendingCollabs.length}>{pendingCollabs.map((c: any) => <Row key={c.id} href="/dashboard/blackboard">{c.fromAgent} wants to use {c.toAgent}&apos;s findings</Row>)}</Section>
      <Section title="Tools to set up" n={setup.length}>{setup.map((t: any) => <Row key={t.id} href="/dashboard/tools"><b>{t.name}</b> (used by {t.agents.join(', ')}) — what to do next: {t.next}</Row>)}</Section>
      <Section title="Results to review" n={d.reviews.length}>{d.reviews.map((t: any) => <Row key={t.id} href="/dashboard/tasks">{t.title}</Row>)}</Section>
      <Section title="Agents paused or over budget" n={stuck.length}>{stuck.map((a: any) => <Row key={a.id} href={!a.isActive ? '/dashboard/agents' : '/dashboard/budget'}>{a.name} — {!a.isActive ? 'paused' : `budget used £${a.budgetUsed.toFixed(2)} of £${a.budgetCap}`}</Row>)}</Section>
    </div>
  );
}
