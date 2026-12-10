'use client';
import { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileText, Lock, Plus, ExternalLink, Trash2, Eye, EyeOff, Save } from 'lucide-react';

type Post = { id: string; slug: string; title: string; excerpt: string | null; contentHtml: string; status: string; source: string | null; publishedAt: string | null; updatedAt: string };
const empty = { id: '', title: '', slug: '', excerpt: '', source: 'HeyCatch' };
const fmt = (d: string) => new Date(d).toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function BlogAdminPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const editor = useRef<HTMLDivElement>(null);

  const load = () =>
    fetch('/api/blog')
      .then(async r => { if (r.status === 403) { setDenied(true); return null; } return r.ok ? r.json() : null; })
      .then(d => d && setPosts(d.posts))
      .catch(e => console.error(e))
      .finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const call = async (payload: Record<string, unknown>) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/blog', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? 'Something went wrong');
      await load();
      return d;
    } catch (e: any) {
      console.error(e); setMsg({ ok: false, text: e.message }); return null;
    } finally { setBusy(false); }
  };

  const startNew = () => { setForm(empty); if (editor.current) editor.current.innerHTML = ''; setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const edit = (p: Post) => {
    setForm({ id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt ?? '', source: p.source ?? '' });
    if (editor.current) editor.current.innerHTML = p.contentHtml;
    setMsg(null); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Keep the formatting from HeyCatch's Copy button; turn plain Markdown into formatted text.
  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData('text/html');
    if (html) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    e.preventDefault();
    const converted = marked.parse(text, { async: false }) as string;
    document.execCommand('insertHTML', false, converted);
    if (!form.title) {
      const h = text.match(/^#\s+(.+)$/m);
      if (h) setForm(f => ({ ...f, title: h[1].trim() }));
    }
  };

  const save = async (publish: boolean) => {
    const content = editor.current?.innerHTML ?? '';
    const d = await call({ action: 'save', ...form, content });
    if (!d?.post) return;
    let post: Post = d.post;
    if (publish && post.status !== 'PUBLISHED') {
      const p = await call({ action: 'publish', id: post.id });
      if (p?.post) post = p.post;
    }
    setForm({ id: post.id, title: post.title, slug: post.slug, excerpt: post.excerpt ?? '', source: post.source ?? '' });
    if (editor.current) editor.current.innerHTML = post.contentHtml;
    setMsg({ ok: true, text: post.status === 'PUBLISHED' ? 'Saved and live on your blog.' : 'Draft saved. Not public yet.' });
  };

  if (denied) return <Card className="max-w-lg mx-auto mt-10"><CardContent className="p-8 text-center"><Lock className="h-6 w-6 mx-auto mb-3 text-muted-foreground" /><p className="font-semibold">Owner only</p><p className="text-sm text-muted-foreground mt-1">The blog is managed by the site owner.</p></CardContent></Card>;
  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  const current = posts.find(p => p.id === form.id);

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><FileText className="h-6 w-6 text-primary" /> Blog</h1>
          <p className="text-sm text-muted-foreground">Paste each HeyCatch article here, check it, then publish it to <a href="/blog" target="_blank" rel="noopener noreferrer" className="text-primary underline">your blog</a>.</p>
        </div>
        <Button variant="outline" onClick={startNew}><Plus className="h-4 w-4 mr-1" /> New article</Button>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">How to add a HeyCatch article</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-1">
          <p>1. In HeyCatch, open today&apos;s blog article and tap <strong className="text-foreground">Copy</strong>.</p>
          <p>2. Tap the article box below and paste. Headings, lists and links are kept.</p>
          <p>3. Add the title (and a short summary if you like), then tap <strong className="text-foreground">Publish</strong>. Back in HeyCatch, mark it as posted.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{form.id ? `Editing${current?.status === 'PUBLISHED' ? ' (live)' : ' (draft)'}` : 'New article'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} aria-label="Article title" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Web address (optional, made from the title)" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} aria-label="Article web address" />
            <Input placeholder="Source (e.g. HeyCatch)" value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} aria-label="Source" />
          </div>
          <textarea placeholder="Short summary for Google and the blog list (optional, made from the article)" value={form.excerpt} onChange={e => setForm({ ...form, excerpt: e.target.value })} rows={2} maxLength={300} aria-label="Summary" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <div
            ref={editor}
            contentEditable
            suppressContentEditableWarning
            onPaste={onPaste}
            role="textbox"
            aria-multiline="true"
            aria-label="Article text"
            data-placeholder="Paste the article here…"
            className="blog-content blog-editor min-h-[320px] max-h-[70vh] overflow-y-auto rounded-xl bg-[#060B18] p-5 ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save(true)} disabled={busy}><Eye className="h-4 w-4 mr-1" /> {current?.status === 'PUBLISHED' ? 'Save changes' : 'Publish'}</Button>
            <Button variant="outline" onClick={() => save(false)} disabled={busy}><Save className="h-4 w-4 mr-1" /> Save draft</Button>
            {current?.status === 'PUBLISHED' && <a href={`/blog/${current.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 text-sm text-primary"><ExternalLink className="h-4 w-4" /> View live</a>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">All articles ({posts.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {posts.length === 0 && <p className="text-sm text-muted-foreground">No articles yet. Paste your first one above.</p>}
          {posts.map(p => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-3">
              <button onClick={() => edit(p)} className="min-w-0 flex-1 text-left">
                <p className="truncate font-medium">{p.title}</p>
                <p className="text-xs text-muted-foreground">
                  <span className={p.status === 'PUBLISHED' ? 'text-emerald-400' : 'text-amber-400'}>{p.status === 'PUBLISHED' ? 'Live' : 'Draft'}</span> · updated {fmt(p.updatedAt)}{p.source ? ` · ${p.source}` : ''}
                </p>
              </button>
              <div className="flex gap-1">
                {p.status === 'PUBLISHED'
                  ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => call({ action: 'unpublish', id: p.id })} title="Take offline"><EyeOff className="h-4 w-4" /></Button>
                  : <Button size="sm" variant="ghost" disabled={busy} onClick={() => call({ action: 'publish', id: p.id })} title="Publish"><Eye className="h-4 w-4" /></Button>}
                <Button size="sm" variant="ghost" disabled={busy} title="Delete" onClick={() => { if (confirm(`Delete "${p.title}"? This cannot be undone.`)) call({ action: 'delete', id: p.id }).then(() => { if (form.id === p.id) startNew(); }); }}><Trash2 className="h-4 w-4 text-red-400" /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
