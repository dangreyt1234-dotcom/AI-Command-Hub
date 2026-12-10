import dns from 'node:dns/promises';
import net from 'node:net';
import vm from 'node:vm';
import { callLLM, estimateCost, type LLMMessage } from './llm';
import { prisma } from './db';
import { getCredential } from './secrets';
import { isConnectorOwner } from './owner-connector';
import { APPS_ACTIONS, runAppsAction } from './connector-tools';
import { getSiteStats, formatSiteStats } from './analytics';
import { requestEmail } from './outbound-email';
import { automationTool } from './automations';

/** Built-in agent tools: web browsing (search + read pages) and a sandboxed terminal. Read/test only — nothing here sends, buys or publishes. */
const UA = 'Mozilla/5.0 (compatible; AICommandHubAgent/1.0; +https://aicommandhub.site)';
const MAX_BYTES = 1_500_000;

function privateIp(ip: string) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function assertPublicUrl(raw: string) {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error('Invalid URL'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http(s) URLs are allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error('Private addresses are blocked');
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(x => x.address);
  if (ips.some(privateIp)) throw new Error('Private addresses are blocked');
  return u;
}

async function safeFetch(raw: string, method = 'GET') {
  let url = (await assertPublicUrl(raw)).toString();
  for (let i = 0; i < 4; i++) {
    const t0 = Date.now();
    const res = await fetch(url, { method, redirect: 'manual', headers: { 'User-Agent': UA, Accept: 'text/html,application/json,text/plain,*/*' }, signal: AbortSignal.timeout(12_000), cache: 'no-store' });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) { url = (await assertPublicUrl(new URL(loc, url).toString())).toString(); continue; }
    let body = '';
    if (method !== 'HEAD' && res.body) {
      const reader = res.body.getReader(); const dec = new TextDecoder(); let n = 0;
      while (true) { const { done, value } = await reader.read(); if (done) break; n += value.length; body += dec.decode(value, { stream: true }); if (n > MAX_BYTES) { reader.cancel().catch(() => {}); break; } }
    }
    return { res, body, url, ms: Date.now() - t0 };
  }
  throw new Error('Too many redirects');
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d));
export function htmlToText(html: string) {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '');
  const text = decode(html.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return { title, text };
}

export async function webSearch(query: string, userId?: string): Promise<string> {
  const q = query.trim().slice(0, 300);
  if (!q) return 'Empty search query.';
  try {
    const r = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=uk-en`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12_000), cache: 'no-store' });
    const html = await r.text();
    const out: string[] = [];
    const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 8) {
      let href = decode(m[1]);
      const uddg = href.match(/[?&]uddg=([^&]+)/)?.[1];
      if (uddg) href = decodeURIComponent(uddg);
      if (href.startsWith('//')) href = 'https:' + href;
      if (/duckduckgo\.com\/y\.js/.test(href)) continue; // ads
      out.push(`${out.length + 1}. ${decode(m[2].replace(/<[^>]+>/g, '')).trim()}\n   ${href}\n   ${decode(m[3].replace(/<[^>]+>/g, '')).trim()}`);
    }
    if (out.length) return out.join('\n');
  } catch (e) { console.error('web search (ddg) failed', e); }
  // Fallback: live web search through the user's own OpenRouter key (Perplexity Sonar returns cited results).
  const orKey = userId ? await getCredential(userId, 'openrouter').catch(() => null) : null;
  if (orKey) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(30_000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orKey}`, 'X-Title': 'AI Command Centre' },
        body: JSON.stringify({ model: 'perplexity/sonar', max_tokens: 700, messages: [{ role: 'user', content: `Search the web and list the 5-8 most relevant current results for: ${q}\nFor each give a title, the full URL and a one-line summary. UK context where relevant.` }] }),
      });
      const j: any = await r.json().catch(() => null);
      const text = j?.choices?.[0]?.message?.content;
      const cites: string[] = j?.citations ?? j?.choices?.[0]?.message?.annotations?.map((a: any) => a?.url_citation?.url).filter(Boolean) ?? [];
      if (r.ok && text) return `${text}${cites.length ? `\n\nSources:\n${cites.map((c, i) => `[${i + 1}] ${c}`).join('\n')}` : ''}`;
      console.error('web search (openrouter) failed', r.status);
    } catch (e) { console.error('web search (openrouter) failed', e); }
  }
  try {
    const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=6&srsearch=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
    const j: any = await r.json();
    const hits = (j?.query?.search ?? []).map((h: any, i: number) => `${i + 1}. ${h.title}\n   https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}\n   ${decode(String(h.snippet).replace(/<[^>]+>/g, ''))}`);
    if (hits.length) return `(Web search unavailable — Wikipedia results)\n${hits.join('\n')}`;
  } catch (e) { console.error('web search (wiki) failed', e); }
  return 'No results found.';
}

export async function openUrl(url: string): Promise<string> {
  const { res, body, url: final } = await safeFetch(url);
  const ct = res.headers.get('content-type') ?? '';
  if (/json/.test(ct)) return `URL: ${final}\nStatus: ${res.status}\n\n${body.slice(0, 6000)}`;
  const { title, text } = /html/.test(ct) ? htmlToText(body) : { title: '', text: body };
  return `URL: ${final}\nStatus: ${res.status}\nTitle: ${title}\n\n${text.slice(0, 6000)}${text.length > 6000 ? '\n…(truncated)' : ''}`;
}

function runJs(code: string): string {
  if (code.length > 4000) return 'Code too long (max 4,000 characters).';
  const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate' });
  const wrapped = `(function(){ const __out = []; const __s = v => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { return String(v); } };
    const console = { log: (...a) => __out.push(a.map(__s).join(' ')), error: (...a) => __out.push('ERROR: ' + a.map(__s).join(' ')), warn: (...a) => __out.push('WARN: ' + a.map(__s).join(' ')) };
    let __r; try { __r = (function(){ ${code}\n })(); } catch (e) { __out.push('Error: ' + (e && e.message)); }
    if (__r !== undefined) __out.push('=> ' + __s(__r));
    return __out.join('\\n').slice(0, 6000); })()`;
  try { return String(vm.runInContext(wrapped, ctx, { timeout: 2000 })) || '(no output)'; }
  catch (e: any) { return `Error: ${e?.message ?? e}`; }
}

export const TERMINAL_HELP = `Sandboxed terminal commands:
  curl <url>     fetch a URL: status, key headers and the start of the body
  head <url>     status and headers only
  time <url>     response time and size
  dns <host>     DNS records (A, AAAA, MX, TXT, NS)
  js <code>      run JavaScript (no network/files; use console.log or return)
  help           this list`;

export async function terminal(cmdline: string): Promise<string> {
  const line = cmdline.trim();
  const [cmd, ...rest] = line.split(/\s+/);
  const arg = line.slice(cmd.length).trim();
  try {
    switch ((cmd ?? '').toLowerCase()) {
      case 'curl': case 'get': {
        const { res, body, url, ms } = await safeFetch(rest.find(x => /^https?:/i.test(x)) ?? arg);
        const hdr = ['content-type', 'server', 'cache-control', 'x-powered-by', 'strict-transport-security'].map(h => res.headers.get(h) ? `${h}: ${res.headers.get(h)}` : '').filter(Boolean).join('\n');
        return `$ ${line}\nHTTP ${res.status} ${res.statusText} (${ms} ms) ${url}\n${hdr}\n\n${body.slice(0, 3000)}`;
      }
      case 'head': {
        const { res, url, ms } = await safeFetch(arg, 'HEAD');
        return `$ ${line}\nHTTP ${res.status} (${ms} ms) ${url}\n${[...res.headers.entries()].slice(0, 25).map(([k, v]) => `${k}: ${v}`).join('\n')}`;
      }
      case 'time': {
        const { res, body, ms, url } = await safeFetch(arg);
        return `$ ${line}\n${url}\nstatus ${res.status} · ${ms} ms · ${(body.length / 1024).toFixed(1)} KB`;
      }
      case 'dns': case 'dig': case 'nslookup': {
        const host = arg.replace(/^https?:\/\//, '').split('/')[0];
        const get = async (f: () => Promise<any>) => { try { return JSON.stringify(await f()); } catch { return '—'; } };
        return `$ ${line}\nA: ${await get(() => dns.resolve4(host))}\nAAAA: ${await get(() => dns.resolve6(host))}\nMX: ${await get(() => dns.resolveMx(host))}\nNS: ${await get(() => dns.resolveNs(host))}\nTXT: ${(await get(() => dns.resolveTxt(host))).slice(0, 1500)}`;
      }
      case 'js': case 'node': return `$ js\n${runJs(arg)}`;
      case 'search': return webSearch(arg);
      case 'open': return openUrl(arg);
      case 'help': case '': return TERMINAL_HELP;
      default: return `Unknown command "${cmd}". This is a sandboxed terminal (not a full shell).\n${TERMINAL_HELP}`;
    }
  } catch (e: any) { return `$ ${line}\nError: ${e?.message ?? e}`; }
}

type ToolAgent = { id: string; name: string; modelTier: string; model?: string | null; tools?: string[] | null };

export function agentToolNames(agent: ToolAgent) {
  const t = agent.tools ?? [];
  return { web: t.includes('web-browsing'), term: t.includes('terminal'), apps: t.includes('connected-apps') };
}

export function toolsPromptLine(agent: ToolAgent) {
  const { web, term } = agentToolNames(agent);
  if (!web && !term) return '';
  return `\n\nLive tools: you ${web ? 'CAN search the web and open pages' : ''}${web && term ? ' and ' : ''}${term ? 'CAN use a sandboxed terminal (curl, head, time, dns, js)' : ''}. Tool results are given to you below when used — base claims on them and cite the URLs.`;
}

function appsLabel(c: { action?: string; query?: string; id?: string; repo?: string; path?: string }) {
  const what: Record<string, string> = { gmail_search: 'Searching Gmail', gmail_read: 'Reading email', drive_search: 'Searching Drive', drive_read: 'Reading Drive file', calendar_upcoming: 'Checking calendar', github_repos: 'Listing GitHub repos', github_issues: 'GitHub issues', github_file: 'Reading GitHub file', github_commit: 'Committing to GitHub', github_branch: 'Creating GitHub branch', github_pr: 'Opening GitHub pull request', onedrive_search: 'Searching OneDrive' };
  const detail = c.query ?? c.repo ? [c.query, c.repo, c.path].filter(Boolean).join(' ') : '';
  return `${what[c.action ?? ''] ?? c.action}${detail ? `: ${detail.slice(0, 100)}` : ''}`;
}

function parseCall(text: string): { tool: string; query?: string; url?: string; command?: string; action?: string; id?: string; days?: number; repo?: string; path?: string; to?: string; subject?: string; body?: string; content?: string; message?: string; branch?: string; base?: string; [k: string]: any } | null {
  const block = text.match(/```(?:tool|json)?\s*([\s\S]*?)```/)?.[1] ?? text.match(/\{[\s\S]*"tool"[\s\S]*\}/)?.[0];
  if (!block) return null;
  try { const j = JSON.parse(block.trim()); return j && typeof j.tool === 'string' ? j : null; } catch { return null; }
}

/**
 * Lets an agent use its tools before writing its answer. Returns the messages to send to the final (streamed) call,
 * with tool results added. If the agent has no tools, the messages are returned unchanged.
 */
export async function runToolPhase(opts: { userId: string; agent: ToolAgent; messages: LLMMessage[]; onStep?: (label: string, result: string) => void; maxSteps?: number }): Promise<LLMMessage[]> {
  const names = agentToolNames(opts.agent);
  const { web, term } = names;
  // Connected accounts hold the owner's private data, so only the owner's agents may read them.
  const owner = isConnectorOwner(opts.userId);
  const apps = names.apps && owner;
  if (!web && !term && !apps && !owner) return opts.messages;
  const avail = [
    owner && '{"tool":"site_stats","days":30}  — real aicommandhub.site analytics: visitors, signups, trials, paid members, subscribers, conversion, top sources',
    ...(apps ? APPS_ACTIONS.map(a => a.includes('WRITE:') ? `${a}  (owner's GitHub)` : `${a}  (read-only, owner's connected accounts)`) : []),
    apps && '{"tool":"send_email","to":"name@company.co.uk","subject":"...","body":"..."}  — QUEUE one email from the owner\'s Gmail. It is NOT sent: it waits for the owner\'s approval. Only use a real address you found, one recipient per call, written as a genuine personal note.',
    apps && '{"tool":"automation","action":"list"}  — n8n-style automations and the owner\'s API Connections (any app/website). Use list first to see connections, ids and the step format. Then: {"tool":"automation","action":"create","name":"...","description":"...","trigger":"MANUAL|SCHEDULE|WEBHOOK","scheduleEvery":"DAILY","steps":[...]} | {"tool":"automation","action":"run","id":"...","input":{}} | {"tool":"automation","action":"fix","id":"..."} (AI repairs the last failed run; or send "steps" to replace them, or "advice":"..." to guide the repair) | {"tool":"automation","action":"call_api","connection":"<name>","path":"/...","query":{}} (GET only) | {"tool":"automation","action":"history","id":"..."} (every earlier setup, saved automatically before each change; add "version":N to see one in full) | {"tool":"automation","action":"restore","id":"...","version":N,"reason":"..."} (put an earlier setup back) | {"tool":"automation","action":"suggest","focus":"..."} (proposes automations for the business from the connected apps) or {"tool":"automation","action":"suggest","name":"...","reason":"...","steps":[...]} (save your own suggestion; it waits for the owner to Accept). Up to 100 steps per automation. Apps already connected (Gmail, Google Drive, Calendar, GitHub, OneDrive) need NO key — use "app" steps for them. Look at the connected apps and suggest automations that would save the owner time or win revenue. Writes to an app wait for the owner\'s approval; never put API keys in steps. MEMORY: every change is saved in version history — always give a "reason" when you fix, check history before rebuilding anything, and if a change breaks an automation or the owner did not want it, restore the previous version yourself. Never claim you cannot remember how an automation was set up. Do not cut down or replace the owner\'s automations unless the task asks for it.',
    web && '{"tool":"web_search","query":"..."}  — search the web',
    web && '{"tool":"open_url","url":"https://..."}  — read a web page',
    term && '{"tool":"terminal","command":"curl https://..."}  — sandboxed terminal: curl | head | time | dns <host> | js <code>',
  ].filter(Boolean).join('\n');
  const protocol: LLMMessage = { role: 'system', content: `TOOL STEP. Before answering you may use live tools to research or test. Available:\n${avail}\n\nReply with EXACTLY ONE tool call in a \`\`\`tool code block (JSON), or reply with just READY if you already have what you need. Use tools when the request needs current facts, prices, competitors, links, or checking a website/API${apps ? ", or the owner's own emails, files, calendar or code" : ''}. Never use tools to buy, sign up or publish, and never send messages directly${apps ? ' — send_email only queues a draft for the owner to approve, so use it only when the task is to contact someone. You HAVE write access to the owner\'s GitHub repos: when a task needs a code or file change there, make it yourself with github_commit (read the file first with github_file, then send the COMPLETE new file content). Never ask the owner to paste files or make the change by hand. Never delete files or repos' : ''}.` };
  const convo: LLMMessage[] = [...opts.messages];
  const results: string[] = [];
  let spent = '';
  for (let step = 0; step < (opts.maxSteps ?? 4); step++) {
    const res = await callLLM({ userId: opts.userId, modelTier: opts.agent.modelTier, model: opts.agent.model, stream: false, maxTokens: apps ? 3000 : 400, messages: [...convo, protocol] });
    if (!res.ok) break;
    const j: any = await res.json().catch(() => null);
    const reply: string = j?.choices?.[0]?.message?.content ?? '';
    spent += reply;
    const call = parseCall(reply);
    if (!call) break;
    let label = '', out = '';
    if (call.tool === 'web_search' && web && call.query) { label = `🔎 Searching: ${call.query}`; out = await webSearch(call.query, opts.userId); }
    else if (call.tool === 'open_url' && web && call.url) { label = `🌐 Reading: ${call.url}`; out = await openUrl(call.url).catch(e => `Error: ${e?.message}`); }
    else if (call.tool === 'apps' && apps && call.action) { label = `📂 ${appsLabel(call)}`; out = await runAppsAction({ ...call, userId: opts.userId }); }
    else if (call.tool === 'site_stats' && owner) { label = `📊 Checking site analytics (${call.days ?? 30} days)`; out = formatSiteStats(await getSiteStats(Number(call.days) || 30)); }
    else if (call.tool === 'send_email' && apps && call.to) { label = `✉️ Queued email for approval: ${String(call.to).slice(0, 80)}`; out = await requestEmail(opts.userId, opts.agent.name, call).catch(e => `Error: ${e?.message}`); }
    else if (call.tool === 'automation' && apps && call.action) { label = `⚙️ Automation: ${call.action}${call.name || call.id ? ` ${String(call.name ?? call.id).slice(0, 80)}` : ''}`; out = await automationTool(opts.userId, opts.agent.name, call).catch(e => `Error: ${e?.message}`); }
    else if (call.tool === 'terminal' && term && call.command) { label = `💻 Terminal: ${call.command.slice(0, 120)}`; out = await terminal(call.command); }
    else break;
    out = out.slice(0, 6000);
    opts.onStep?.(label, out);
    results.push(`${label}\n${out}`);
    spent += out;
    convo.push({ role: 'assistant', content: reply }, { role: 'user', content: `TOOL RESULT:\n${out}` });
  }
  if (spent) {
    const cost = estimateCost(opts.agent.modelTier, spent.length, 0);
    await prisma.agent.update({ where: { id: opts.agent.id }, data: { budgetUsed: { increment: cost } } }).catch(e => console.error('tool usage record failed', e));
  }
  if (!results.length) return opts.messages;
  const extra = `\n\n=== Results from the live tools you just used ===\n\n${results.join('\n\n---\n\n').slice(0, 20000)}\n\nNow write your full answer to the request above using these results. Cite the URLs you relied on.`;
  const out = [...opts.messages];
  const last = out[out.length - 1];
  if (last?.role === 'user') out[out.length - 1] = { ...last, content: last.content + extra };
  else out.push({ role: 'user', content: extra.trim() });
  return out;
}
