'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageSquarePlus, X, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';

const KINDS = [
  { v: 'SUGGESTION', l: 'Suggestion' },
  { v: 'BUG', l: 'Something went wrong' },
  { v: 'FIX', l: 'Fix idea' },
  { v: 'OTHER', l: 'Other' },
];

export function FeedbackWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('SUGGESTION');
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (message.trim().length < 5) { toast.error('Please write a little more.'); return; }
    setBusy(true);
    try {
      const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, message, name, email, website, page: pathname }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not send');
      setSent(true); setMessage('');
    } catch (e: any) { console.error(e); toast.error(e.message || 'Could not send'); }
    finally { setBusy(false); }
  };

  // The chat screen has its own send box in that corner, so the button stays off it.
  if (pathname?.startsWith('/dashboard/chat')) return null;

  return (
    <>
      <button onClick={() => { setOpen(true); setSent(false); }} aria-label="Send feedback"
        className="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-primary text-primary-foreground shadow-lg px-4 py-2.5 text-sm font-medium hover:opacity-90">
        <MessageSquarePlus className="h-4 w-4" /><span className="hidden sm:inline">Feedback</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-xl bg-card border border-border shadow-2xl p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center">
              <h3 className="font-display font-semibold">Send us feedback</h3>
              <button className="ml-auto text-muted-foreground hover:text-foreground" onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            {sent ? (
              <div className="text-center py-6 space-y-2">
                <Check className="h-8 w-8 text-green-500 mx-auto" />
                <p className="text-sm">Thank you — your message has been received.</p>
                <button className="text-xs text-primary" onClick={() => setSent(false)}>Send another</button>
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">Spotted a problem, have an idea or a fix? Tell us below.</p>
                <div className="flex flex-wrap gap-1.5">
                  {KINDS.map(k => (
                    <button key={k.v} onClick={() => setKind(k.v)}
                      className={`rounded-full px-3 py-1 text-xs border ${kind === k.v ? 'bg-primary/15 border-primary text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}>{k.l}</button>
                  ))}
                </div>
                <textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={3000} rows={5} placeholder="What would you like to tell us?"
                  className="w-full rounded-lg bg-background border border-border p-2.5 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={name} onChange={e => setName(e.target.value)} placeholder="Name (optional)" className="rounded-lg bg-background border border-border p-2 text-sm" />
                  <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email (optional)" type="email" className="rounded-lg bg-background border border-border p-2 text-sm" />
                </div>
                <input value={website} onChange={e => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                <button onClick={send} disabled={busy} className="w-full flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground py-2 text-sm font-medium disabled:opacity-60">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}Send
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
