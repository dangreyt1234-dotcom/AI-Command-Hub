'use client';
import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Database, Search, Plus, Pin, Trash2 } from 'lucide-react';
import { FadeIn } from '@/components/ui/animate';
import { toast } from 'sonner';

export default function MemoryPage() {
  const [memories, setMemories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ content: '', tags: '', isPinned: false });

  const load = (q = '') => fetch(`/api/memory?q=${q}`).then(r => r.json()).then(setMemories).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!form.content) { toast.error('Content required'); return; }
    await fetch('/api/memory', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: form.content, tags: form.tags.split(',').map(s => s.trim()).filter(Boolean), isPinned: form.isPinned }) });
    toast.success('Memory saved'); setShowNew(false); setForm({ content: '', tags: '', isPinned: false }); load();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this memory? This cannot be undone.')) return;
    const res = await fetch(`/api/memory?id=${id}`, { method: 'DELETE' });
    if (res.ok) { toast.success('Memory deleted'); load(search); } else toast.error('Could not delete memory');
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <FadeIn>
        <div className="flex items-center justify-between">
          <div><h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2"><Database className="h-5 w-5 text-primary" />Business Memory</h1>
            <p className="text-sm text-muted-foreground">Searchable long-term memory for your business</p></div>
          <Button size="sm" onClick={() => setShowNew(true)}><Plus className="h-4 w-4 mr-1" />Add Memory</Button>
        </div>
      </FadeIn>
      <div className="flex gap-2">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search memories..." onKeyDown={(e) => { if (e.key === 'Enter') load(search); }} />
        </div>
        <Button variant="outline" onClick={() => load(search)}>Search</Button>
      </div>
      <div className="space-y-3">
        {(memories ?? []).length === 0 ? <Card><CardContent className="p-6 text-center text-muted-foreground">No memories yet</CardContent></Card> :
          (memories ?? []).map((m: any) => (
            <Card key={m.id}>
              <CardContent className="p-4">
                <div className="flex items-start gap-2">
                  {m.isPinned && <Pin className="h-3 w-3 text-primary mt-1 shrink-0" />}
                  <div className="flex-1">
                    <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                    <div className="flex items-center gap-2 mt-2">
                      {(m.tags ?? []).map((t: string) => <Badge key={t} variant="outline" className="text-xs">{t}</Badge>)}
                      <span className="text-xs text-muted-foreground ml-auto">{m.source}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" aria-label="Delete memory" onClick={() => remove(m.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>
      <Sheet open={showNew} onOpenChange={setShowNew}>
        <SheetContent>
          <SheetHeader><SheetTitle>Add Memory</SheetTitle></SheetHeader>
          <div className="space-y-4 mt-4">
            <div><Label>Content</Label><Textarea value={form.content} onChange={(e) => setForm({...form, content: e.target.value})} rows={4} placeholder="What to remember..." /></div>
            <div><Label>Tags (comma-separated)</Label><Input value={form.tags} onChange={(e) => setForm({...form, tags: e.target.value})} placeholder="strategy, finance" /></div>
            <div className="flex items-center gap-2"><input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({...form, isPinned: e.target.checked})} /><Label>Pin (always included in agent context)</Label></div>
            <Button className="w-full" onClick={create}>Save Memory</Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
