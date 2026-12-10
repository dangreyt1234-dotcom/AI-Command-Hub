'use client';
import { useCallback, useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Pencil, Trash2, Plus, CheckCircle2, Info } from 'lucide-react';
import { toast } from 'sonner';
import { SimpleTabs } from '@/components/ui/simple-tabs';

type Conn = { id: string; name: string; baseUrl: string; authType: string; authKeyName?: string | null; secretLast4?: string | null; hasSecret: boolean; defaultHeaders?: any; notes?: string | null; createdBy: string };
type App = { name: string; connected: boolean; actions: string[] };

const selectCls = 'flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
export const AUTH_LABELS: Record<string, string> = {
  NONE: 'No authentication',
  BEARER: 'Bearer token / access token',
  API_KEY_HEADER: 'API key in a header',
  API_KEY_QUERY: 'API key in the URL',
  BASIC: 'Username & password (Basic)',
  CUSTOM_HEADERS: 'Secret headers (any names)',
  OAUTH_CLIENT: 'OAuth client ID & secret',
};
const AUTH_HELP: Record<string, string> = {
  NONE: 'For public APIs that need no key.',
  BEARER: 'Most modern APIs (OpenAI, Stripe, Notion, Airtable, HubSpot private apps…). Paste the token; it is sent as "Authorization: Bearer …".',
  API_KEY_HEADER: 'The site tells you to send the key in a header such as X-API-Key or api-key. Enter the header name and the key.',
  API_KEY_QUERY: 'The site tells you to add the key to the web address, e.g. ?api_key=… or ?key=…. Enter the parameter name and the key.',
  BASIC: 'Enter "username:password", or put the username in the box above and only the password here. Also works for "key:secret" pairs (e.g. Mailchimp, Twilio).',
  CUSTOM_HEADERS: 'For sites that need more than one secret, e.g. a client ID and a secret in separate headers. Enter them as JSON.',
  OAUTH_CLIENT: 'For APIs that give you a client ID and client secret (client-credentials). We fetch and refresh the access token for you.',
};
const SECRET_PLACEHOLDER: Record<string, string> = {
  CUSTOM_HEADERS: '{"X-Client-Id":"abc","X-Client-Secret":"xyz"}',
  OAUTH_CLIENT: '{"client_id":"...","client_secret":"...","scope":"optional"}',
  BASIC: 'username:password',
};
const blankConn = { id: '', name: '', baseUrl: '', authType: 'BEARER', authKeyName: '', secret: '', defaultHeaders: '', notes: '' };

export function ApiConnections({ showApps = true }: { showApps?: boolean }) {
  const [data, setData] = useState<{ connections: Conn[]; apps?: App[] } | null>(null);
  const [conn, setConn] = useState(blankConn);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState('list');

  const load = useCallback(async () => {
    try {
      const d = await fetch('/api/automations').then(r => r.json());
      if (d.error) { toast.error(d.error); return; }
      setData({ connections: d.connections ?? [], apps: d.apps ?? [] });
    } catch (e) { console.error(e); toast.error('Could not load connections'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: any, key: string) => {
    setBusy(key);
    try {
      const res = await fetch('/api/automations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) { toast.error(d.error || 'Something went wrong'); return null; }
      return d;
    } catch (e) { console.error(e); toast.error('Something went wrong'); return null; } finally { setBusy(''); }
  };

  const saveConn = async () => {
    const d = await post({ action: 'saveConnection', ...conn, id: conn.id || undefined }, 'conn');
    if (d) { toast.success('Connection saved'); setConn(blankConn); setTab('list'); load(); }
  };
  const editConn = (c: Conn) => { setConn({ id: c.id, name: c.name, baseUrl: c.baseUrl, authType: c.authType, authKeyName: c.authKeyName ?? '', secret: '', defaultHeaders: c.defaultHeaders ? JSON.stringify(c.defaultHeaders) : '', notes: c.notes ?? '' }); setTab('add'); };
  const testConn = async (c: Conn) => {
    const d = await post({ action: 'testConnection', id: c.id, path: '' }, `test-${c.id}`);
    if (d) (d.result.ok ? toast.success : toast.error)(`${c.name}: HTTP ${d.result.status} in ${d.result.ms} ms`);
  };

  const a = conn.authType;
  const keyNameLabel = a === 'API_KEY_HEADER' ? 'Header name' : a === 'API_KEY_QUERY' ? 'URL parameter name' : a === 'BASIC' ? 'Username (optional)' : a === 'OAUTH_CLIENT' ? 'Token URL' : '';
  const keyNamePh = a === 'API_KEY_HEADER' ? 'X-API-Key' : a === 'API_KEY_QUERY' ? 'api_key' : a === 'BASIC' ? 'username' : 'https://auth.example.com/oauth/token';
  const secretLabel = a === 'CUSTOM_HEADERS' ? 'Secret headers (JSON)' : a === 'OAUTH_CLIENT' ? 'Client details (JSON)' : a === 'BASIC' ? 'Password (or username:password)' : 'Key / token';
  const connections = data?.connections ?? [];

  return (
    <div className="space-y-3">
      <SimpleTabs value={tab} onChange={setTab} tabs={[
        { value: 'list', label: 'Your connections', count: connections.length },
        { value: 'add', label: conn.id ? 'Edit connection' : 'Add new' },
        ...(showApps && data?.apps?.length ? [{ value: 'apps', label: 'Already connected', count: data.apps.filter(x => x.connected).length }] : []),
      ]} />

      {tab === 'list' && (
        <div className="divide-y">
          {connections.map(c => (
            <div key={c.id} className="flex items-start gap-2 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground truncate">{c.baseUrl}</p>
                <p className="text-[11px] text-muted-foreground">{AUTH_LABELS[c.authType] ?? c.authType}{c.authType !== 'NONE' ? (c.hasSecret ? (c.secretLast4 === 'json' ? ' · secrets saved' : ` · key ••••${c.secretLast4 ?? ''}`) : ' · no key yet') : ''}{c.createdBy !== 'user' ? ` · added by ${c.createdBy}` : ''}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => testConn(c)} disabled={busy === `test-${c.id}`}>Test</Button>
              <Button size="sm" variant="ghost" title="Edit" onClick={() => editConn(c)}><Pencil className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" title="Delete" onClick={async () => { if (!confirm(`Delete ${c.name}?`)) return; if (await post({ action: 'deleteConnection', id: c.id }, 'del')) { toast.success('Deleted'); load(); } }}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          {data && !connections.length && (
            <div className="py-6 text-center space-y-2">
              <p className="text-sm text-muted-foreground">No custom APIs yet.</p>
              <Button size="sm" onClick={() => setTab('add')}><Plus className="h-4 w-4 mr-1" />Add your first</Button>
            </div>
          )}
        </div>
      )}

      {tab === 'add' && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">Connect any website or app that offers an API. Secrets are encrypted and never shown to agents — automations and agents just use the connection name.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Name</Label><Input value={conn.name} onChange={e => setConn({ ...conn, name: e.target.value })} placeholder="e.g. Shopify" /></div>
            <div className="space-y-1"><Label>Base URL</Label><Input value={conn.baseUrl} onChange={e => setConn({ ...conn, baseUrl: e.target.value })} placeholder="https://api.example.com" /></div>
          </div>
          <div className="space-y-1"><Label>How does this site sign you in?</Label>
            <select className={selectCls} value={a} onChange={e => setConn({ ...conn, authType: e.target.value, secret: '' })}>
              {Object.entries(AUTH_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <p className="text-[11px] text-muted-foreground flex gap-1"><Info className="h-3 w-3 shrink-0 mt-0.5" />{AUTH_HELP[a]}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {keyNameLabel && <div className={`space-y-1 ${a === 'OAUTH_CLIENT' ? 'sm:col-span-2' : ''}`}><Label>{keyNameLabel}</Label><Input value={conn.authKeyName} onChange={e => setConn({ ...conn, authKeyName: e.target.value })} placeholder={keyNamePh} /></div>}
            {a !== 'NONE' && (a === 'CUSTOM_HEADERS' || a === 'OAUTH_CLIENT'
              ? <div className="space-y-1 sm:col-span-2"><Label>{secretLabel}</Label><Textarea rows={3} className="font-mono text-xs" autoComplete="off" value={conn.secret} onChange={e => setConn({ ...conn, secret: e.target.value })} placeholder={conn.id ? 'Leave blank to keep the saved secrets' : SECRET_PLACEHOLDER[a]} /></div>
              : <div className="space-y-1"><Label>{secretLabel}</Label><Input type="password" autoComplete="off" value={conn.secret} onChange={e => setConn({ ...conn, secret: e.target.value })} placeholder={conn.id ? 'Leave blank to keep the saved key' : SECRET_PLACEHOLDER[a] ?? ''} /></div>)}
          </div>
          <div className="space-y-1"><Label>Extra headers (JSON, optional, not secret)</Label><Input value={conn.defaultHeaders} onChange={e => setConn({ ...conn, defaultHeaders: e.target.value })} placeholder='{"Accept":"application/json"}' /></div>
          <div className="space-y-1"><Label>Notes for the agents (optional)</Label><Input value={conn.notes} onChange={e => setConn({ ...conn, notes: e.target.value })} placeholder="e.g. /v1/orders lists orders; docs at …" /></div>
          <div className="flex gap-2">
            <Button onClick={saveConn} disabled={busy === 'conn'}><Plus className="h-4 w-4 mr-1" />{conn.id ? 'Save connection' : 'Add connection'}</Button>
            <Button variant="ghost" onClick={() => { setConn(blankConn); setTab('list'); }}>Cancel</Button>
          </div>
        </div>
      )}

      {tab === 'apps' && data?.apps && (
        <div className="rounded-lg bg-emerald-500/10 p-3 space-y-2">
          <p className="text-sm font-medium flex items-center gap-1"><CheckCircle2 className="h-4 w-4 text-emerald-500" />Already connected — no API key needed</p>
          <div className="flex flex-wrap gap-1.5">
            {data.apps.map(x => <span key={x.name} className={`rounded-full px-2 py-0.5 text-[11px] ${x.connected ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-muted text-muted-foreground'}`}>{x.name}{x.connected ? ' ✓' : ' (not connected)'}</span>)}
          </div>
          <p className="text-[11px] text-muted-foreground">Automations and agents use these through &quot;app&quot; steps. Only add a custom API for apps that aren&apos;t listed.</p>
        </div>
      )}
    </div>
  );
}
