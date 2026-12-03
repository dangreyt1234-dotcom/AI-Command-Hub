'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Briefcase, Plus, ArrowRight, Trash2 } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

const STAGES = ['VALIDATE', 'LAUNCH', 'MEASURE', 'IMPROVE', 'NEXT_OPPORTUNITY'];
const STAGE_LABELS: Record<string, string> = { VALIDATE: 'Validate', LAUNCH: 'Launch', MEASURE: 'Measure', IMPROVE: 'Improve', NEXT_OPPORTUNITY: 'Next Opportunity' };

export default function BusinessPage() {
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', goal: '' });

  const load = () => fetch('/api/business').then(r => r.json()).then(setBusinesses).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.name) { toast.error('Name required'); return; }
    await fetch('/api/business', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    toast.success('Business created'); setShowNew(false); load();
  };

  const advanceStage = async (id: string, currentStage: string) => {
    const idx = STAGES.indexOf(currentStage);
    if (idx >= STAGES.length - 1) return;
    await fetch('/api/business', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, stage: STAGES[idx + 1] }) });
    toast.success('Stage advanced'); load();
  };

  const remove = async (id: string, name: string) => {
    if (!window.confirm(`Delete business "${name}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/business?id=${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Business deleted'); load(); } else toast.error('Could not delete business');
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  const active = (businesses ?? []).find((b: any) => b?.isActive);

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center justify-between">
          <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Briefcase className="h-5 w-5 text-primary" />Business Portfolio</h1>
            <p className="text-sm text-muted-foreground">Focus on one business idea at a time</p></div>
          <Button size="sm" onClick={() => setShowNew(true)}><Plus className="h-4 w-4 mr-1" />New Business</Button>
        </div>
      </FadeIn>
      {active && (
        <Card className="border-primary/30">
          <CardHeader><CardTitle className="text-sm flex items-center gap-2">Active: {active.name}<Badge variant="default" className="ml-auto">{STAGE_LABELS[active.stage] ?? active.stage}</Badge></CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{active.description}</p>
            {active.goal && <p className="text-sm mt-2"><strong>Goal:</strong> {active.goal}</p>}
            <div className="flex items-center gap-1 mt-4 overflow-x-auto">
              {STAGES.map((s, i) => (
                <div key={s} className="flex items-center">
                  <div className={`px-3 py-1 rounded-full text-xs font-medium ${active.stage === s ? 'bg-primary text-primary-foreground' : STAGES.indexOf(active.stage) > i ? 'bg-green-500/20 text-green-600' : 'bg-muted text-muted-foreground'}`}>{STAGE_LABELS[s]}</div>
                  {i < STAGES.length - 1 && <ArrowRight className="h-3 w-3 text-muted-foreground mx-1" />}
                </div>
              ))}
            </div>
            <Button size="sm" className="mt-4" variant="outline" onClick={() => advanceStage(active.id, active.stage)} disabled={active.stage === 'NEXT_OPPORTUNITY'}>
              Advance to Next Stage <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
            <Button size="sm" className="mt-4 ml-2" variant="outline" onClick={() => remove(active.id, active.name)}>
              <Trash2 className="h-4 w-4 mr-1 text-destructive" />Delete
            </Button>
          </CardContent>
        </Card>
      )}
      {(businesses ?? []).filter((b: any) => !b?.isActive).length > 0 && (
        <div><h2 className="font-semibold text-sm mb-2">Pipeline (Parked Ideas)</h2>
          {(businesses ?? []).filter((b: any) => !b?.isActive).map((b: any) => (
            <Card key={b.id} className="mb-2"><CardContent className="p-3 flex items-center"><span className="text-sm">{b.name}</span> <Badge variant="secondary" className="ml-2 text-xs">{STAGE_LABELS[b.stage] ?? b.stage}</Badge><Button size="sm" variant="ghost" className="ml-auto" aria-label="Delete business" onClick={() => remove(b.id, b.name)}><Trash2 className="h-4 w-4 text-destructive" /></Button></CardContent></Card>
          ))}
        </div>
      )}
      <Sheet open={showNew} onOpenChange={setShowNew}>
        <SheetContent>
          <SheetHeader><SheetTitle>New Business Idea</SheetTitle></SheetHeader>
          <div className="space-y-4 mt-4">
            <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Business name" /></div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} rows={3} /></div>
            <div><Label>Goal</Label><Input value={form.goal} onChange={(e) => setForm({...form, goal: e.target.value})} placeholder="What you want to achieve" /></div>
            <Button className="w-full" onClick={create}>Create & Set Active</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
