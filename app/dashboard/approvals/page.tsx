'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Shield, Check, X, MessageSquare, ChevronDown, ChevronUp } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';
import { APPROVAL_LABELS } from '@/lib/types';
import { ApprovalHideSetting } from '@/components/dashboard/hub';
import { SimpleTabs } from '@/components/ui/simple-tabs';

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState('pending');
  const load = () => fetch('/api/approvals').then(r => r.json()).then(setApprovals).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const update = async (a: any, status: string) => {
    const note = notes[a.id]?.trim();
    if (status === 'REJECTED' && !window.confirm(`Reject "${a.title}"?`)) return;
    if (status === 'CHANGES_REQUESTED' && !note) { toast.error('Type what you want changed in the comment box first'); return; }
    setBusy(a.id);
    const r = await fetch('/api/approvals', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id, status, reason: note || null }) });
    setBusy(null);
    if (!r.ok) { toast.error('Could not update approval'); return; }
    toast.success(`${status === 'APPROVED' ? 'Approved' : status === 'REJECTED' ? 'Rejected' : 'Changes requested'} — agents are carrying on`);
    window.dispatchEvent(new Event('approvals-changed'));
    setTimeout(() => window.dispatchEvent(new Event('live-work-changed')), 1500);
    load();
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const pendingCount = approvals.filter(a => a.status === 'PENDING').length;
  const shown = approvals.filter(a => (a.status === 'PENDING') === (tab === 'pending'));

  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Shield className="h-5 w-5 text-amber-500" />Approval Gates</h1>
        <p className="text-sm text-muted-foreground">{pendingCount ? `${pendingCount} waiting for your decision.` : 'Nothing waiting for you.'} You can also tell the Overseer "approved" in chat.</p>
        <ApprovalHideSetting />
      </FadeIn>
      <SimpleTabs value={tab} onChange={setTab} tabs={[
        { value: 'pending', label: 'Waiting for you', count: pendingCount },
        { value: 'decided', label: 'Decided', count: approvals.length - pendingCount },
      ]} />
      <div className="space-y-4">
        {shown.length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">{tab === 'pending' ? 'Nothing waiting for you' : 'No decided approvals yet'}</CardContent></Card> :
          shown.map((a: any) => {
            const open = expanded[a.id];
            const pending = a.status === 'PENDING';
            return (
              <Card key={a.id} className={pending ? 'border-amber-500/40' : ''}>
                <CardContent className="p-4 space-y-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm break-words">{a.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <Badge variant="outline" className="text-xs">{APPROVAL_LABELS[a.category] ?? a.category}</Badge>
                      <Badge variant={pending ? 'destructive' : a.status === 'APPROVED' ? 'default' : 'secondary'} className="text-xs">{a.status.replace('_', ' ')}</Badge>
                      <span className="text-xs text-muted-foreground">{a.agentName}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2 whitespace-pre-wrap break-words">{open ? a.description : a.description?.slice?.(0, 240)}{!open && a.description?.length > 240 ? '…' : ''}</p>
                    {a.description?.length > 240 && (
                      <button className="text-xs text-primary mt-1 flex items-center gap-1" onClick={() => setExpanded(e => ({ ...e, [a.id]: !open }))}>
                        {open ? <><ChevronUp className="h-3 w-3" />Show less</> : <><ChevronDown className="h-3 w-3" />Read in full</>}
                      </button>
                    )}
                    {a.reason && !pending && <p className="text-xs mt-2 break-words"><span className="font-medium">Note:</span> {a.reason}</p>}
                  </div>
                  {pending && (
                    <>
                      <Textarea value={notes[a.id] ?? ''} onChange={e => setNotes(n => ({ ...n, [a.id]: e.target.value }))}
                        placeholder="Optional comment (required if requesting changes)" rows={2} className="w-full text-sm resize-y" />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <Button className="h-12 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={busy === a.id} onClick={() => update(a, 'APPROVED')}><Check className="h-5 w-5 mr-2" />Approve</Button>
                        <Button className="h-12" variant="outline" disabled={busy === a.id} onClick={() => update(a, 'CHANGES_REQUESTED')}><MessageSquare className="h-5 w-5 mr-2" />Request changes</Button>
                        <Button className="h-12" variant="destructive" disabled={busy === a.id} onClick={() => update(a, 'REJECTED')}><X className="h-5 w-5 mr-2" />Reject</Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
      </div>
    </div>
  );
}
