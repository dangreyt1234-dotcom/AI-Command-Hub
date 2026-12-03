import { getOwnerConnectorToken } from './owner-connector';

/**
 * Read-only access to the owner's one-click connected accounts (Gmail, Drive, Calendar, GitHub, OneDrive).
 * Only ever used for the app owner (isConnectorOwner). Nothing here sends, edits, deletes or shares.
 */
export const APPS_ACTIONS = [
  '{"tool":"apps","action":"gmail_search","query":"from:x newer_than:7d"}  — search the owner\'s Gmail (Gmail search syntax)',
  '{"tool":"apps","action":"gmail_read","id":"<message id>"}  — read one email in full',
  '{"tool":"apps","action":"drive_search","query":"words"}  — find Google Drive files',
  '{"tool":"apps","action":"drive_read","id":"<file id>"}  — read a Drive file (Docs, Sheets, Slides, text, PDF name only)',
  '{"tool":"apps","action":"calendar_upcoming","days":14}  — upcoming Google Calendar events',
  '{"tool":"apps","action":"github_repos"}  — list GitHub repositories',
  '{"tool":"apps","action":"github_issues","repo":"owner/name"}  — open issues and PRs',
  '{"tool":"apps","action":"github_file","repo":"owner/name","path":"README.md"}  — read a file from a repo',
  '{"tool":"apps","action":"onedrive_search","query":"words"}  — find OneDrive files',
];

const cap = (s: string, n = 5000) => (s.length > n ? s.slice(0, n) + '\n…(cut)' : s);
const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&quot;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const b64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

async function api(service: string, url: string, raw = false): Promise<any> {
  const t = await getOwnerConnectorToken(service);
  if (!t.ok) throw new Error(t.status === 400 ? `${service} is not connected — connect it in Tool Hub → One-click connections.` : `Could not reach ${service} (${t.error}).`);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${t.token}`, Accept: raw ? '*/*' : 'application/json', 'User-Agent': 'AICommandHub' }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${service} API returned ${res.status}${res.status === 403 ? ' (permission not granted for this connection)' : ''}`);
  return raw ? res.text() : res.json();
}

function gmailBody(p: any): string {
  if (!p) return '';
  if (p.mimeType === 'text/plain' && p.body?.data) return b64url(p.body.data);
  for (const part of p.parts ?? []) { const t = gmailBody(part); if (t) return t; }
  if (p.mimeType === 'text/html' && p.body?.data) return strip(b64url(p.body.data));
  return '';
}
const hdr = (m: any, n: string) => m.payload?.headers?.find((h: any) => h.name.toLowerCase() === n)?.value ?? '';

export async function runAppsAction(c: { action?: string; query?: string; id?: string; days?: number; repo?: string; path?: string }): Promise<string> {
  const q = (c.query ?? '').slice(0, 300);
  try {
    switch (c.action) {
      case 'gmail_search': {
        const list = await api('GMAILUSER', `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=${encodeURIComponent(q)}`);
        const ids: string[] = (list.messages ?? []).map((m: any) => m.id);
        if (!ids.length) return `Gmail: no emails match "${q}".`;
        const msgs = await Promise.all(ids.map(id => api('GMAILUSER', `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`).catch(() => null)));
        return 'Gmail results:\n' + msgs.filter(Boolean).map((m: any, i) => `${i + 1}. [id ${m.id}] ${hdr(m, 'subject') || '(no subject)'}\n   From: ${hdr(m, 'from')} · ${hdr(m, 'date')}\n   ${strip(m.snippet ?? '')}`).join('\n');
      }
      case 'gmail_read': {
        if (!c.id) return 'gmail_read needs an id from gmail_search.';
        const m = await api('GMAILUSER', `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(c.id)}?format=full`);
        return cap(`Subject: ${hdr(m, 'subject')}\nFrom: ${hdr(m, 'from')}\nTo: ${hdr(m, 'to')}\nDate: ${hdr(m, 'date')}\n\n${gmailBody(m.payload) || strip(m.snippet ?? '')}`);
      }
      case 'drive_search': {
        const esc = q.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const filter = q ? `(name contains '${esc}' or fullText contains '${esc}') and trashed = false` : 'trashed = false';
        const r = await api('GOOGLEDRIVEUSER', `https://www.googleapis.com/drive/v3/files?pageSize=10&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=${encodeURIComponent(filter)}`);
        const f = r.files ?? [];
        return f.length ? 'Drive files:\n' + f.map((x: any, i: number) => `${i + 1}. [id ${x.id}] ${x.name} (${x.mimeType.split('.').pop()}) · modified ${x.modifiedTime?.slice(0, 10)}\n   ${x.webViewLink ?? ''}`).join('\n') : `Drive: no files match "${q}".`;
      }
      case 'drive_read': {
        if (!c.id) return 'drive_read needs an id from drive_search.';
        const id = encodeURIComponent(c.id);
        const meta = await api('GOOGLEDRIVEUSER', `https://www.googleapis.com/drive/v3/files/${id}?fields=name,mimeType,size`);
        const mt: string = meta.mimeType;
        const exp: Record<string, string> = { 'application/vnd.google-apps.document': 'text/plain', 'application/vnd.google-apps.spreadsheet': 'text/csv', 'application/vnd.google-apps.presentation': 'text/plain' };
        let text: string;
        if (exp[mt]) text = await api('GOOGLEDRIVEUSER', `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(exp[mt])}`, true);
        else if (/^text\/|json|csv|xml|markdown/.test(mt) && Number(meta.size ?? 0) < 2_000_000) text = await api('GOOGLEDRIVEUSER', `https://www.googleapis.com/drive/v3/files/${id}?alt=media`, true);
        else if (/^text\/|json|csv|xml|markdown/.test(mt)) return `${meta.name} is too large to read here (${Math.round(Number(meta.size) / 1e6)} MB).`;
        else return `${meta.name} is a ${mt} file — its contents can't be read as text here.`;
        return cap(`File: ${meta.name}\n\n${mt.includes('html') ? strip(text) : text}`, 6000);
      }
      case 'calendar_upcoming': {
        const days = Math.min(Math.max(Number(c.days) || 14, 1), 60);
        const now = new Date();
        const r = await api('GOOGLECALENDAR', `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=${encodeURIComponent(now.toISOString())}&timeMax=${encodeURIComponent(new Date(now.getTime() + days * 864e5).toISOString())}`);
        const ev = r.items ?? [];
        return ev.length ? `Calendar (next ${days} days, times as stored):\n` + ev.map((e: any) => `• ${e.start?.dateTime ?? e.start?.date} — ${e.summary ?? '(no title)'}${e.location ? ` @ ${e.location}` : ''}`).join('\n') : `Calendar: nothing in the next ${days} days.`;
      }
      case 'github_repos': {
        const r = await api('GITHUBUSER', 'https://api.github.com/user/repos?sort=updated&per_page=20');
        if (!(r as any[]).length) return 'GitHub: no repositories are visible on this connection.';
        return 'GitHub repositories:\n' + (r as any[]).map(x => `• ${x.full_name}${x.private ? ' (private)' : ''} — ${x.description ?? ''} · updated ${x.updated_at?.slice(0, 10)}`).join('\n');
      }
      case 'github_issues': {
        if (!c.repo || !/^[\w.-]+\/[\w.-]+$/.test(c.repo)) return 'github_issues needs repo as owner/name.';
        const r = await api('GITHUBUSER', `https://api.github.com/repos/${c.repo}/issues?state=open&per_page=20`);
        return (r as any[]).length ? `Open issues/PRs in ${c.repo}:\n` + (r as any[]).map(x => `• #${x.number} ${x.pull_request ? '[PR] ' : ''}${x.title} — ${x.user?.login}`).join('\n') : `${c.repo}: no open issues.`;
      }
      case 'github_file': {
        if (!c.repo || !/^[\w.-]+\/[\w.-]+$/.test(c.repo) || !c.path) return 'github_file needs repo (owner/name) and path.';
        const r = await api('GITHUBUSER', `https://api.github.com/repos/${c.repo}/contents/${c.path.split('/').map(encodeURIComponent).join('/')}`);
        if (Array.isArray(r)) return `${c.path} is a folder:\n` + r.map((x: any) => `• ${x.type === 'dir' ? '📁' : '📄'} ${x.path}`).join('\n');
        return cap(`${c.repo}/${c.path}\n\n${r.encoding === 'base64' ? Buffer.from(r.content, 'base64').toString('utf8') : String(r.content ?? '')}`, 6000);
      }
      case 'onedrive_search': {
        const r = await api('ONEDRIVE', `https://graph.microsoft.com/v1.0/me/drive/root/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?$top=10&$select=name,webUrl,lastModifiedDateTime,size`);
        const v = r.value ?? [];
        return v.length ? 'OneDrive files:\n' + v.map((x: any) => `• ${x.name} · modified ${x.lastModifiedDateTime?.slice(0, 10)}\n  ${x.webUrl}`).join('\n') : `OneDrive: no files match "${q}".`;
      }
      default: return `Unknown apps action "${c.action}".`;
    }
  } catch (e: any) {
    console.error('apps tool failed', c.action, e?.message);
    return `Error: ${e?.message ?? 'connected app request failed'}`;
  }
}
