'use client';
import { useEffect, useState, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MessageSquare, Send, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { FadeIn } from '@/components/ui/animate';

// Hide the Overseer's machine-readable ```actions block; the execution report below it says what happened.
const displayText = (s: string) => s.replace(/```actions[\s\S]*?(```|$)/g, '').replace(/\n{3,}/g, '\n\n').trim();

export default function ChatPage() {
  const [agents, setAgents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [messages, setMessages] = useState<{role: string; content: string}[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch('/api/agents').then(r => r.json()).then(setAgents); }, []);

  const reloadHistory = async (id: string) => {
    try { const r = await fetch(`/api/chat?agentId=${id}`); if (r.ok) setMessages(await r.json()); } catch (e) { console.error(e); }
  };

  // Replies keep running on the server if the phone locks or you switch apps — pick them up when you come back.
  useEffect(() => {
    if (!selected) return;
    const onVisible = () => { if (document.visibilityState === 'visible' && !sending) reloadHistory(selected.id); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [selected, sending]);

  const selectAgent = async (a: any) => {
    setSelected(a); setMessages([]);
    try { const r = await fetch(`/api/chat?agentId=${a.id}`); if (r.ok) setMessages(await r.json()); } catch (e) { console.error(e); }
    setTimeout(() => scrollRef.current?.scrollIntoView(), 100);
  };

  const clearChat = async () => {
    if (!selected || !window.confirm(`Clear your whole conversation with ${selected.name}? This cannot be undone.`)) return;
    const r = await fetch(`/api/chat?agentId=${selected.id}`, { method: 'DELETE' });
    if (r.ok) { setMessages([]); toast.success('Chat cleared'); } else toast.error('Could not clear chat');
  };

  const sendMessage = async () => {
    if (!input.trim() || !selected || sending) return;
    const msg = input; setInput(''); setSending(true);
    setMessages(prev => [...prev, { role: 'user', content: msg }]);
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agentId: selected.id, message: msg }) });
      if (!res.ok) { const e = await res.json().catch(() => ({})); toast.error(e?.error ?? 'Message failed'); setSending(false); return; }
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let assistantMsg = '';
      let partialRead = '';
      let finished = false;
      setMessages(prev => [...prev, { role: 'assistant', content: '' }]);
      while (true) {
        const { done, value } = await reader!.read();
        if (done) break;
        partialRead += decoder.decode(value, { stream: true });
        const lines = partialRead.split('\n');
        partialRead = lines.pop() ?? '';
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const p = JSON.parse(line.slice(6));
              if (p.chunk) { assistantMsg += p.chunk; setMessages(prev => { const n = [...prev]; n[n.length - 1] = { role: 'assistant', content: assistantMsg }; return n; }); }
              if (p.status === 'done') finished = true;
              if (p.status === 'error') { finished = true; toast.error(`${selected.name} hit an error: ${p.message ?? 'unknown'}`); }
            } catch {}
          }
        }
      }
      if (!finished) throw new Error('stream ended early');
    } catch (err) {
      console.error(err);
      // Connection dropped — the server keeps working and saves the reply, so fetch it shortly.
      toast.info(`Connection dropped — ${selected.name} is still working. The reply will appear here when it's done.`);
      const id = selected.id;
      [15000, 45000, 90000].forEach(ms => setTimeout(() => reloadHistory(id), ms));
    }
    setSending(false);
    window.dispatchEvent(new Event('approvals-changed'));
    setTimeout(() => scrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] max-w-5xl mx-auto w-full min-w-0">
      <FadeIn>
        <h1 className="font-display text-xl font-bold tracking-tight flex items-center gap-2 mb-4"><MessageSquare className="h-5 w-5 text-primary" />Agent Chat</h1>
      </FadeIn>
      <div className="flex flex-col md:flex-row gap-3 md:gap-4 flex-1 min-h-0">
        {/* Agent list: horizontal strip on mobile, sidebar on desktop */}
        <div className="flex md:flex-col gap-1 md:w-40 lg:w-56 shrink-0 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto md:space-y-1 pb-1 md:pb-0">
          {(agents ?? []).map((a: any) => (
            <button key={a.id} onClick={() => selectAgent(a)}
              className={`shrink-0 md:w-full text-left p-2 rounded-lg text-xs flex items-center gap-2 transition-colors whitespace-nowrap ${selected?.id === a.id ? 'bg-primary/10 text-primary border border-primary/30' : 'hover:bg-accent border border-transparent'}`}>
              <span>{a.avatar}</span><span className="truncate">{a.name}</span>
            </button>
          ))}
        </div>
        {/* Chat area */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">Select an agent to chat</div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">{selected.avatar} {selected.name}</span>
                <Button size="sm" variant="ghost" onClick={clearChat} disabled={sending || messages.length === 0}><Trash2 className="h-4 w-4 mr-1 text-destructive" />Clear chat</Button>
              </div>
              {selected.isOverseer && <p className="text-xs text-muted-foreground mb-2">The Overseer can see all your agents, tasks and loops, set priorities and run them for you (up to 6 runs per message). Say "approved" (or "reject the contract one") and he will record your decision in the Approvals inbox.</p>}
              <Card className="flex-1 min-h-0 min-w-0 overflow-hidden">
                <div className="h-full w-full overflow-y-auto overflow-x-hidden">
                  <CardContent className="p-3 sm:p-4 space-y-3 w-full min-w-0">
                    {messages.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Start a conversation with {selected.name}</p>}
                    {messages.map((m, i) => (
                      <div key={i} className={`flex w-full min-w-0 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[88%] sm:max-w-[80%] min-w-0 rounded-xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.content ? (displayText(m.content) || '…') : <Loader2 className="h-4 w-4 animate-spin" />}</p>
                        </div>
                      </div>
                    ))}
                    <div ref={scrollRef} />
                  </CardContent>
                </div>
              </Card>
              <div className="flex items-end gap-2 mt-3 w-full">
                <Textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Message ${selected.name}...`} rows={2}
                  className="flex-1 min-w-0 min-h-[44px] max-h-40 resize-none text-sm"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} />
                <Button onClick={sendMessage} disabled={sending} size="icon" className="h-11 w-11 shrink-0"><Send className="h-4 w-4" /></Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
