'use client';
import { useEffect, useState } from 'react';
import { Loader2, Trash2, MessageSquarePlus } from 'lucide-react';
import { toast } from 'sonner';

const TABS = [{ v: 'NEW', l: 'New' }, { v: 'REVIEWED', l: 'Reviewed' }, { v: 'DONE', l: 'Done' }];
const KIND_LABEL: Record<string, string> = { SUGGESTION: 'Suggestion', BUG: 'Something went wrong', FIX: 'Fix idea', OTHER: 'Other' };
const KIND_COLOUR: Record<string, string> = { SUGGESTION: 'bg-sky-500/15 text-sky-400', BUG: 'bg-red-500/15 text-red-400', FIX: 'bg-green-500/15 text-green-400', OTHER: 'bg-muted text-muted-foreground' };

export default function FeedbackPage() {
  const [items, setItems] = useState<any[] | null>(null);
  const [owner, setOwner] = useState(false);
  const [tab, setTab] = useState('NEW');

  const load = () => fetch('/api/feedback').then(r => r.json()).then(d => { setItems(d.items ?? []); setOwner(!!d.owner); }).catch(e => { console.error(e); setItems([]); });
  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, status: string) => {
    const r = await fetch('/api/feedback', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) });
    if (!r.ok) { toast.error('Could not update'); return; }
    load();
  };
  const remove = async (id: string) => {
    if (!confirm('Delete this feedback?')) return;
    const r = await fetch(`/api/feedback?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!r.ok) { toast.error('Could not delete'); return; }
    load();
  };

  if (!items) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  const shown = items.filter(i => i.status === tab);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold flex items-center gap-2"><MessageSquarePlus className="h-6 w-6 text-primary" />Feedback</h1>
        <p className="text-sm text-muted-foreground mt-1">{owner ? 'Suggestions, fix ideas and problem reports sent from the Feedback button on your site.' : 'Feedback you have sent. Use the Feedback button at the bottom right to send more.'}</p>
      </div>
      <div className="flex gap-1 border-b border-border">
        {TABS.map(t => {
          const n = items.filter(i => i.status === t.v).length;
          return (
            <button key={t.v} onClick={() => setTab(t.v)} className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === t.v ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              {t.l} <span className="ml-1 text-xs opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-12">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {shown.map(f => (
            <div key={f.id} className="rounded-xl bg-card shadow-sm border border-border p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-medium ${KIND_COLOUR[f.kind] ?? KIND_COLOUR.OTHER}`}>{KIND_LABEL[f.kind] ?? f.kind}</span>
                <span className="text-muted-foreground">{new Date(f.createdAt).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}</span>
                {f.page && <span className="text-muted-foreground font-mono truncate max-w-[200px]">{f.page}</span>}
              </div>
              <p className="text-sm whitespace-pre-wrap">{f.message}</p>
              {(f.name || f.email) && <p className="text-xs text-muted-foreground">{f.name}{f.name && f.email ? ' · ' : ''}{f.email && <span suppressHydrationWarning>{f.email}</span>}</p>}
              {owner && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {TABS.filter(t => t.v !== f.status).map(t => (
                    <button key={t.v} onClick={() => setStatus(f.id, t.v)} className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent">Mark {t.l.toLowerCase()}</button>
                  ))}
                  <button onClick={() => remove(f.id)} className="ml-auto rounded-md px-2 py-1 text-xs text-red-400 hover:bg-red-500/10 flex items-center gap-1"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
