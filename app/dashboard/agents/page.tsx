'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { Bot, Plus, Settings, Zap, Brain, Trash2 } from 'lucide-react';
import { FadeIn, Stagger, StaggerItem } from '@/components/ui/animate';
import { toast } from 'sonner';

export default function AgentsPage() {
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);
  const [showNew, setShowNew] = useState(false);
  const [newAgent, setNewAgent] = useState({ name: '', slug: '', role: '', systemPrompt: '', modelTier: 'STANDARD', budgetCap: 3 });

  const load = () => fetch('/api/agents').then(r => r.json()).then(setAgents).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const updateAgent = async (id: string, data: any) => {
    await fetch(`/api/agents/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    toast.success('Agent updated');
    load();
  };

  const deleteAgent = async (id: string, name: string) => {
    if (!window.confirm(`Delete agent "${name}" and its chat history? This cannot be undone.`)) return;
    const res = await fetch(`/api/agents/${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Agent deleted'); setSelected(null); load(); } else toast.error((await res.json().catch(() => ({})))?.error ?? 'Could not delete agent');
  };

  const createAgent = async () => {
    if (!newAgent.name || !newAgent.systemPrompt) { toast.error('Name and prompt required'); return; }
    await fetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...newAgent, slug: newAgent.name.toLowerCase().replace(/\s+/g, '-'), avatar: '🤖' }) });
    toast.success('Agent created'); setShowNew(false); load();
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center justify-between">
          <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Bot className="h-5 w-5 text-primary" /> Agents</h1>
            <p className="text-sm text-muted-foreground">Configure and manage your AI specialist agents</p></div>
          <Button size="sm" onClick={() => setShowNew(true)}><Plus className="h-4 w-4 mr-1" />New Agent</Button>
        </div>
      </FadeIn>
      <Stagger staggerDelay={0.03}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(agents ?? []).map((agent: any) => (
            <StaggerItem key={agent.id}>
              <Card className="cursor-pointer hover:shadow-lg transition-all" onClick={() => setSelected(agent)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-2xl">{agent.avatar}</span>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sm truncate">{agent.name}</h3>
                      <p className="text-xs text-muted-foreground truncate">{agent.role}</p>
                    </div>
                    {agent.isOverseer && <Brain className="h-4 w-4 text-primary shrink-0" />}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={agent.isActive ? 'default' : 'secondary'} className="text-xs">{agent.isActive ? 'Active' : 'Paused'}</Badge>
                    <Badge variant="outline" className="text-xs">{agent.modelTier}</Badge>
                    <span className="text-xs text-muted-foreground ml-auto font-mono">£{agent.budgetUsed?.toFixed?.(4) ?? '0'}/{agent.budgetCap}</span>
                  </div>
                </CardContent>
              </Card>
            </StaggerItem>
          ))}
        </div>
      </Stagger>

      {/* Agent Config Sheet */}
      <Sheet open={!!selected} onOpenChange={() => setSelected(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle className="flex items-center gap-2"><Settings className="h-4 w-4" />{selected?.name}</SheetTitle></SheetHeader>
          {selected && (
            <div className="space-y-4 mt-4">
              <div><Label>System Prompt</Label><Textarea value={selected.systemPrompt} onChange={(e) => setSelected({...selected, systemPrompt: e.target.value})} rows={6} /></div>
              <div><Label>Focus Areas (comma-separated)</Label><Input value={(selected.focusAreas ?? []).join(', ')} onChange={(e) => setSelected({...selected, focusAreas: e.target.value.split(',').map((s: string) => s.trim())})} /></div>
              <div><Label>Goals (comma-separated)</Label><Input value={(selected.goals ?? []).join(', ')} onChange={(e) => setSelected({...selected, goals: e.target.value.split(',').map((s: string) => s.trim())})} /></div>
              <div><Label>Rules (comma-separated)</Label><Input value={(selected.rules ?? []).join(', ')} onChange={(e) => setSelected({...selected, rules: e.target.value.split(',').map((s: string) => s.trim())})} /></div>
              <div><Label>Tone</Label><Input value={selected.tone ?? ''} onChange={(e) => setSelected({...selected, tone: e.target.value})} /></div>
              <div><Label>Model Tier</Label>
                <select className="w-full p-2 rounded-lg border bg-background text-foreground" value={selected.modelTier} onChange={(e) => setSelected({...selected, modelTier: e.target.value})}>
                  <option value="CHEAP">Cheap (Fast, low cost)</option><option value="STANDARD">Standard</option><option value="STRONG">Strong (Best quality)</option>
                </select></div>
              <div><Label>Budget Cap (£)</Label><Input type="number" step="0.5" value={selected.budgetCap} onChange={(e) => setSelected({...selected, budgetCap: parseFloat(e.target.value)})} /></div>
              <div className="flex items-center gap-2"><Switch checked={selected.isActive} onCheckedChange={(v) => setSelected({...selected, isActive: v})} /><Label>Active</Label></div>
              <Button className="w-full" onClick={() => { updateAgent(selected.id, { systemPrompt: selected.systemPrompt, focusAreas: selected.focusAreas, goals: selected.goals, rules: selected.rules, tone: selected.tone, modelTier: selected.modelTier, budgetCap: selected.budgetCap, isActive: selected.isActive }); setSelected(null); }}><Zap className="h-4 w-4 mr-1" />Save Changes</Button>
              {!selected.isOverseer && <Button variant="outline" className="w-full" onClick={() => deleteAgent(selected.id, selected.name)}><Trash2 className="h-4 w-4 mr-1 text-destructive" />Delete Agent</Button>}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* New Agent Sheet */}
      <Sheet open={showNew} onOpenChange={setShowNew}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Create Custom Agent</SheetTitle></SheetHeader>
          <div className="space-y-4 mt-4">
            <div><Label>Name</Label><Input value={newAgent.name} onChange={(e) => setNewAgent({...newAgent, name: e.target.value})} placeholder="Agent name" /></div>
            <div><Label>Role</Label><Input value={newAgent.role} onChange={(e) => setNewAgent({...newAgent, role: e.target.value})} placeholder="What this agent does" /></div>
            <div><Label>System Prompt</Label><Textarea value={newAgent.systemPrompt} onChange={(e) => setNewAgent({...newAgent, systemPrompt: e.target.value})} rows={6} placeholder="Instructions for the agent..." /></div>
            <div><Label>Model Tier</Label>
              <select className="w-full p-2 rounded-lg border bg-background text-foreground" value={newAgent.modelTier} onChange={(e) => setNewAgent({...newAgent, modelTier: e.target.value})}>
                <option value="CHEAP">Cheap</option><option value="STANDARD">Standard</option><option value="STRONG">Strong</option>
              </select></div>
            <div><Label>Budget Cap (£)</Label><Input type="number" value={newAgent.budgetCap} onChange={(e) => setNewAgent({...newAgent, budgetCap: parseFloat(e.target.value)})} /></div>
            <Button className="w-full" onClick={createAgent}><Plus className="h-4 w-4 mr-1" />Create Agent</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
