'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Settings, Save } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

export default function SettingsPage() {
  const [settings, setSettings] = useState<any>({ dailyBudgetCap: 10, monthlyBudgetCap: 100, approvalThreshold: 1, autoPause: true });
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetch('/api/settings').then(r => r.json()).then(setSettings).finally(() => setLoading(false)); }, []);

  const save = async () => {
    await fetch('/api/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
    toast.success('Settings saved');
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Settings className="h-5 w-5" />Settings</h1>
      </FadeIn>
      <Card>
        <CardHeader><CardTitle className="text-sm">Budget Controls</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div><Label>Daily Budget Cap (£)</Label><Input type="number" step="1" value={settings.dailyBudgetCap} onChange={(e) => setSettings({...settings, dailyBudgetCap: parseFloat(e.target.value)})} /></div>
          <div><Label>Monthly Budget Cap (£)</Label><Input type="number" step="5" value={settings.monthlyBudgetCap} onChange={(e) => setSettings({...settings, monthlyBudgetCap: parseFloat(e.target.value)})} /></div>
          <div><Label>Approval Threshold (£) — Runs above this require approval</Label><Input type="number" step="0.5" value={settings.approvalThreshold} onChange={(e) => setSettings({...settings, approvalThreshold: parseFloat(e.target.value)})} /></div>
          <div className="flex items-center gap-2"><Switch checked={settings.autoPause} onCheckedChange={(v) => setSettings({...settings, autoPause: v})} /><Label>Auto-pause when budget cap is hit</Label></div>
          <Button onClick={save}><Save className="h-4 w-4 mr-1" />Save Settings</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm">Subscription</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Subscription management will be available after Stripe is connected.</p>
          <div className="mt-3 p-3 bg-muted rounded-lg text-xs">
            <p><strong>Free:</strong> 3 agents, 10 loop runs/month</p>
            <p><strong>Pro (£19/month):</strong> All agents, unlimited loops, priority models</p>
            <p><strong>Team (£49/month):</strong> Multiple users, shared workspace, admin controls</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
