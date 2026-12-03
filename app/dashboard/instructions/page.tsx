'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Lightbulb, Check, Trash2 } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

export default function InstructionsPage() {
  const [instructions, setInstructions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const load = () => fetch('/api/instructions').then(r => r.json()).then(setInstructions).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const markDone = async (id: string) => {
    await fetch('/api/instructions', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, isDone: true }) });
    toast.success('Marked as done'); load();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this instruction? This cannot be undone.')) return;
    const res = await fetch(`/api/instructions?id=${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Instruction deleted'); load(); } else toast.error('Could not delete instruction');
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Lightbulb className="h-5 w-5 text-yellow-500" />Simple Instructions</h1>
        <p className="text-sm text-muted-foreground">Step-by-step actions your agents need you to do</p>
      </FadeIn>
      <div className="space-y-3">
        {(instructions ?? []).filter((i: any) => !i?.isDone).length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">Nothing pending — you&apos;re all caught up!</CardContent></Card> : null}
        {(instructions ?? []).map((inst: any) => (
          <Card key={inst.id} className={inst.isDone ? 'opacity-50' : ''}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <h3 className="font-semibold text-sm">{inst.title}</h3>
                  {inst.agentName && <span className="text-xs text-muted-foreground">From: {inst.agentName}</span>}
                  <ol className="mt-2 space-y-1">
                    {(inst.steps ?? []).map((step: any, i: number) => (
                      <li key={i} className="text-sm flex items-start gap-2"><span className="font-mono text-xs text-primary font-bold mt-0.5">{i + 1}.</span>{typeof step === 'string' ? step : step?.text ?? ''}</li>
                    ))}
                  </ol>
                </div>
                <div className="flex gap-1">
                  {!inst.isDone && <Button size="sm" onClick={() => markDone(inst.id)}><Check className="h-4 w-4 mr-1" />Done</Button>}
                  <Button size="sm" variant="outline" aria-label="Delete instruction" onClick={() => remove(inst.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
              {inst.isDone && <Badge variant="default" className="mt-2 text-xs">Completed</Badge>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
