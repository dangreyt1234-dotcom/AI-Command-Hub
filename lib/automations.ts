import crypto from 'crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { prisma } from './db';
import { encrypt, decrypt, getCredential } from './secrets';
import { callLLM, estimateCost, llmErrorMessage } from './llm';
import { requestEmail } from './outbound-email';
import { runAppsAction } from './connector-tools';
import { getOwnerConnectorToken, isConnectorOwner } from './owner-connector';

/**
 * Automations: n8n-style workflows. An automation is a list of steps run in order; each step can use the output of
 * earlier ones through {{templates}}. API Connections hold the base URL + auth for any app or website (secret encrypted).
 * Nothing here spends money: write requests by agents and anything flagged requireApproval wait for the owner's approval.
 */

export const STEP_TYPES = ['http', 'app', 'ai', 'agent_task', 'condition', 'set', 'email_draft', 'delay', 'find_prospects', 'tailor_emails'] as const;
/** Actions on the owner's already-connected accounts (no API key needed). Write actions wait for approval when an agent runs them. */
export const APP_STEP_ACTIONS: Record<string, { service: string; label: string; write?: boolean }> = {
  gmail_search: { service: 'Gmail', label: 'Search Gmail' },
  gmail_read: { service: 'Gmail', label: 'Read an email' },
  drive_search: { service: 'Google Drive', label: 'Search Drive' },
  drive_read: { service: 'Google Drive', label: 'Read a Drive file' },
  calendar_upcoming: { service: 'Google Calendar', label: 'Upcoming events' },
  github_repos: { service: 'GitHub', label: 'List repos' },
  github_issues: { service: 'GitHub', label: 'Open issues' },
  github_file: { service: 'GitHub', label: 'Read a file' },
  github_commit: { service: 'GitHub', label: 'Commit a file', write: true },
  github_branch: { service: 'GitHub', label: 'Create a branch', write: true },
  github_pr: { service: 'GitHub', label: 'Open a pull request', write: true },
  onedrive_search: { service: 'OneDrive', label: 'Search OneDrive' },
};
export const AUTH_TYPES = ['NONE', 'BEARER', 'API_KEY_HEADER', 'API_KEY_QUERY', 'BASIC', 'CUSTOM_HEADERS', 'OAUTH_CLIENT'] as const;
export const TRIGGERS = ['MANUAL', 'SCHEDULE', 'WEBHOOK'] as const;
export const SCHEDULES = ['HOURLY', 'DAILY', 'WEEKLY'] as const;
const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
export const MAX_STEPS = 100;
const MAX_BODY = 200_000;

export type Step = { type: string; name?: string; [k: string]: any };
export type StepLog = { index: number; name: string; type: string; status: 'ok' | 'error' | 'skipped' | 'stopped' | 'running' | 'warn'; ms: number; summary: string; output?: any; error?: string };

export const STEP_GUIDE = `Up to ${MAX_STEPS} steps run in order. Each is a JSON object with "type" and an optional short "name". Use {{input.field}} for the trigger data (webhook body or manual input), {{steps.0.json.some.path}} / {{steps.<name>.text}} for earlier step outputs, and {{now}} for the current time.
- {"type":"http","name":"get_orders","connection":"<API connection name>","method":"GET|POST|PUT|PATCH|DELETE","path":"/v1/orders","query":{"limit":"10"},"headers":{},"body":{...}}  — call an API. Use "url":"https://..." instead of connection+path for a public URL with no key.
- {"type":"app","name":"enquiries","action":"gmail_search","query":"subject:enquiry newer_than:1d"}  — use the owner's ALREADY-CONNECTED accounts with NO API key and NO connection needed. Actions: gmail_search (query), gmail_read (id), drive_search (query), drive_read (id), calendar_upcoming (days), github_repos, github_issues (repo), github_file (repo, path), github_commit (repo, path, content, message, branch — write), github_branch (repo, branch — write), github_pr (repo, branch, message, content — write), onedrive_search (query). Output is text in {{steps.<name>.text}}.
- {"type":"ai","name":"summary","prompt":"Summarise these orders: {{steps.get_orders.text}}","json":false}  — ask the AI; set "json":true to get JSON back.
- {"type":"agent_task","agent":"<exact agent name>","title":"...","description":"..."}  — hand work to an agent (it runs automatically).
- {"type":"condition","left":"{{steps.0.status}}","op":"==|!=|>|<|>=|<=|contains|exists|empty","right":"200","message":"plain reason shown when it stops"}  — stop the run here if false (optional message explains why).
- {"type":"set","name":"site","value":{"siteUrl":"{{steps.extract.json.url || input.url || 'https://example.com'}}"},"require":["siteUrl"]}  — build CONCRETE values for later steps (templates are resolved when the step runs, so later steps read real values via {{steps.site.json.siteUrl}}).
Fallbacks: {{a || b || 'text'}} uses the first non-empty value. Allowed literals: quoted text, numbers, true, false, null and [] (an empty list stays a list). Paths may use list items (a[0] or a.0) and a trailing .slice(start,end). A set step's output is {{steps.<name>.json}} (also .value). No other operators or code are allowed in {{ }}.
Safety: add "require":["field",...] to any step — after templates resolve, if a listed field is empty the run stops safely (or add "onMissing":"skip" to just skip that step). For set steps the fields are keys of "value"; for other steps they are the step's own fields (e.g. "to" on email_draft). A condition step can use "skip":N to skip the next N steps instead of stopping the run.
Only refer to EARLIER steps. Step names must be unique. Saving is refused if a template points at a missing or later step.
- {"type":"email_draft","to":"{{input.email}}","subject":"...","body":"..."}  — queue an email from the owner's Gmail; it is only sent after approval.
- {"type":"email_draft","name":"draft_emails","forEach":"{{steps.prospects.json.list}}","to":"{{item.email}}","subject":"Quick idea for {{item.company}}","body":"..."}  — one draft per item in a list (max 50); {{item.field}} is the current item. Use this instead of separate numbered draft steps.
- {"type":"delay","seconds":5}  — wait (max 10 seconds).
- {"type":"find_prospects","name":"find_prospects","audience":"design, marketing and digital agencies","area":"Sussex, Kent and London","keywords":"AI agents, workflow automation","limit":5,"exclude":"{{steps.existing_suppression.text}}"}  — search the web for matching businesses, open their websites and return ONLY contact emails actually published there (never guessed). Output: {{steps.find_prospects.json.list}} = [{email, company, url}] (limit up to 50; anyone already emailed is skipped automatically, so each run finds new businesses). "exclude" text skips any email or domain it contains (e.g. people already emailed). area can be towns, counties, countries, "english-speaking" (UK, Ireland, USA, Canada, Australia, New Zealand), "europe" or "worldwide". audience can include "small businesses", "freelancers" and "people interested in AI"; "aiOnly":true keeps only sites that mention AI/automation. Each item also has kind (business|freelancer), country, aiInterest and sometimes a consent note.
- {"type":"tailor_emails","name":"tailor","forEach":"{{steps.prospects.json.list}}","instructions":"<the owner's brief: what we offer, tone, call to action>","maxWords":140}  — the AI reads each company's own website and writes a bespoke email for it (subject + body) that mentions something real about that company and follows the instructions. Output: {{steps.tailor.json.list}} = the same items plus subject and body. Follow it with {"type":"email_draft","forEach":"{{steps.tailor.json.list}}","to":"{{item.email}}","subject":"{{item.subject}}","body":"{{item.body}}"} so every tailored email waits in Approvals. Usual chain: find_prospects → set prospects → condition (list != []) → tailor_emails → email_draft.
Add "continueOnError":true to a step to keep going if it fails.`;

// ---------- SSRF protection (same rules as the agents' browsing tool) ----------
function privateIp(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
export async function assertPublicUrl(raw: string) {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error(`Invalid URL: ${raw.slice(0, 120)}`); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http(s) URLs are allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error('Private addresses are blocked');
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(x => x.address);
  if (ips.some(privateIp)) throw new Error('Private addresses are blocked');
  return u;
}

// ---------- Templates ----------
function getPath(obj: any, path: string) {
  return path.split('.').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
const asText = (v: any) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v));
const isBlank = (v: any) => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
const TPL = /\{\{\s*([^{}]+?)\s*\}\}/g;
const TPL_WHOLE = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/;
const LITERAL = /^(?:'([^']*)'|"([^"]*)"|(-?\d+(?:\.\d+)?)|(true|false|null|\[\s*\]|\{\s*\}))$/;
const KEYWORD: Record<string, any> = { true: true, false: false, null: null };
const litValue = (lit: RegExpMatchArray) => lit[4] !== undefined ? (lit[4] in KEYWORD ? KEYWORD[lit[4]] : lit[4].startsWith('[') ? [] : {}) : lit[3] !== undefined ? Number(lit[3]) : (lit[1] ?? lit[2]);
const ROOTS = ['input', 'steps', 'now', 'automation', 'item'];
/** Splits {{ a || b || 'fallback' }} into its parts. */
const exprParts = (expr: string) => expr.split('||').map(p => p.trim()).filter(Boolean);
const SLICE = /^(.+?)\.slice\(\s*(-?\d+)\s*(?:,\s*(-?\d+)\s*)?\)$/;
/** Turns a[0] into a.0 and pulls out an optional trailing .slice(a,b). */
function parsePath(part: string) {
  const m = part.match(SLICE);
  const path = (m ? m[1] : part).replace(/\[(\d+)\]/g, '.$1');
  return { path, slice: m ? [Number(m[2]), m[3] !== undefined ? Number(m[3]) : undefined] as const : null };
}
function resolvePath(part: string, ctx: any) {
  const { path, slice } = parsePath(part);
  const v = getPath(ctx, path);
  return slice && (Array.isArray(v) || typeof v === 'string') ? v.slice(slice[0], slice[1]) : v;
}
/** First part that resolves to a non-empty value wins; quoted text / numbers are literal fallbacks. */
function evalExpr(expr: string, ctx: any) {
  let fallback: any = undefined;
  for (const part of exprParts(expr)) {
    const lit = part.match(LITERAL);
    const v = lit ? litValue(lit) : resolvePath(part, ctx);
    if (lit) fallback = v;
    if (!isBlank(v)) return v;
  }
  // Everything was empty: an explicit literal fallback such as [] or '' still wins (so lists stay lists).
  return fallback === null ? undefined : fallback;
}
export function render(v: any, ctx: any): any {
  if (typeof v === 'string') {
    const whole = v.match(TPL_WHOLE);
    if (whole) { const r = evalExpr(whole[1], ctx); return r === undefined ? '' : r; }
    return v.replace(TPL, (_, p) => asText(evalExpr(p, ctx)));
  }
  if (Array.isArray(v)) return v.map(x => render(x, ctx));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, render(x, ctx)]));
  return v;
}

// ---------- Validation ----------
export function normaliseSteps(raw: any): Step[] {
  let steps = raw;
  if (typeof steps === 'string') { try { steps = JSON.parse(steps); } catch { throw new Error('Steps must be valid JSON (an array of steps)'); } }
  if (steps && !Array.isArray(steps) && Array.isArray(steps.steps)) steps = steps.steps;
  if (!Array.isArray(steps) || !steps.length) throw new Error('An automation needs at least one step');
  if (steps.length > MAX_STEPS) throw new Error(`Max ${MAX_STEPS} steps`);
  return steps.map((s: any, i: number) => {
    if (!s || typeof s !== 'object' || !STEP_TYPES.includes(s.type)) throw new Error(`Step ${i + 1}: type must be one of ${STEP_TYPES.join(', ')}`);
    if (s.type === 'app' && !APP_STEP_ACTIONS[s.action]) throw new Error(`Step ${i + 1}: an app step needs "action" — one of ${Object.keys(APP_STEP_ACTIONS).join(', ')}`);
    if (s.type === 'http' && !s.url && !s.connection) throw new Error(`Step ${i + 1}: an http step needs a "connection" or a "url"`);
    if (s.type === 'http' && s.method && !['GET', 'HEAD', ...WRITE_METHODS].includes(String(s.method).toUpperCase())) throw new Error(`Step ${i + 1}: unsupported method ${s.method}`);
    if (s.type === 'ai' && !s.prompt) throw new Error(`Step ${i + 1}: an ai step needs a "prompt"`);
    if (s.type === 'agent_task' && (!s.agent || !s.title)) throw new Error(`Step ${i + 1}: an agent_task step needs "agent" and "title"`);
    if (s.type === 'tailor_emails' && !s.forEach) throw new Error(`Step ${i + 1}: a tailor_emails step needs "forEach" (the list of contacts)`);
    if (s.type === 'email_draft' && (!s.to || !s.subject)) throw new Error(`Step ${i + 1}: an email_draft step needs "to" and "subject"`);
    return s as Step;
  });
}
/**
 * Checks the wiring between steps so a fix to one step can't silently break a later one: every {{steps.X}} must point
 * at an EARLIER step that exists, every template must use a known variable, and only "||" fallbacks are allowed.
 */
export function lintSteps(steps: Step[]): string[] {
  const issues: string[] = [];
  const names = new Map<string, number>();
  steps.forEach((s, i) => { if (s.name && !names.has(s.name)) names.set(s.name, i); });
  const dup = steps.map(s => s.name).filter((n, i, a) => n && a.indexOf(n) !== i);
  if (dup.length) issues.push(`Step names must be unique — duplicated: ${[...new Set(dup)].join(', ')}`);
  steps.forEach((s, i) => {
    const label = `Step ${i + 1}${s.name ? ` (${s.name})` : ''}`;
    const strings: string[] = [];
    const walk = (v: any) => { if (typeof v === 'string') strings.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(s);
    for (const m of strings.flatMap(x => [...x.matchAll(TPL)])) {
      for (const part of exprParts(m[1])) {
        if (LITERAL.test(part)) continue;
        const { path } = parsePath(part);
        if (!/^[\w.\-]+$/.test(path)) { issues.push(`${label}: "{{${m[1]}}}" is not supported — only paths (a.b, a[0], .slice(0,2)) and || fallbacks to quoted text, numbers, true, false, null or [] are allowed`); continue; }
        const [root, ref] = path.split('.');
        if (!ROOTS.includes(root)) { issues.push(`${label}: "{{${part}}}" is unknown — start with input., steps., now or automation.`); continue; }
        if (root !== 'steps') continue;
        if (!ref) { issues.push(`${label}: "{{${part}}}" needs a step number or name`); continue; }
        const idx = /^\d+$/.test(ref) ? Number(ref) : names.get(ref);
        if (idx === undefined) issues.push(`${label}: refers to a step called "${ref}" that doesn't exist`);
        else if (idx >= i) issues.push(`${label}: refers to step "${ref}", which runs ${idx === i ? 'as this same step' : 'later'} — it has no output yet`);
      }
    }
    if (s.require !== undefined && !Array.isArray(s.require)) issues.push(`${label}: "require" must be a list of field names`);
  });
  return [...new Set(issues)];
}
export function assertWiring(steps: Step[]) {
  const issues = lintSteps(steps);
  if (issues.length) throw new Error(`The steps aren't wired up correctly:\n- ${issues.slice(0, 10).join('\n- ')}`);
  return steps;
}

export const hasWriteSteps = (steps: Step[]) => steps.some(s => (s.type === 'http' && WRITE_METHODS.includes(String(s.method ?? 'GET').toUpperCase())) || (s.type === 'app' && APP_STEP_ACTIONS[s.action]?.write));

// ---------- Already-connected apps (no key needed) ----------
const APP_SERVICES: { name: string; service: string }[] = [
  { name: 'Gmail', service: 'GMAILUSER' }, { name: 'Google Drive', service: 'GOOGLEDRIVEUSER' }, { name: 'Google Calendar', service: 'GOOGLECALENDAR' },
  { name: 'GitHub', service: 'GITHUBUSER' }, { name: 'OneDrive', service: 'ONEDRIVE' },
];
let appsCache: { at: number; data: { name: string; connected: boolean; actions: string[] }[] } | null = null;
/** Which of the owner's accounts are already connected (cached 2 minutes). Only the owner's account can use them. */
export async function connectedApps(userId: string) {
  if (!isConnectorOwner(userId)) return [];
  if (!appsCache || Date.now() - appsCache.at > 120_000) {
    const ghPat = !!(await getCredential(userId, 'github').catch(() => null))?.trim();
    const data = await Promise.all(APP_SERVICES.map(async a => {
      const t = await getOwnerConnectorToken(a.service).catch(() => ({ ok: false } as any));
      const connected = !!t.ok || (a.name === 'GitHub' && ghPat);
      return { name: a.name, connected, actions: Object.entries(APP_STEP_ACTIONS).filter(([, v]) => v.service === a.name).map(([k]) => k) };
    }));
    appsCache = { at: Date.now(), data };
  }
  return appsCache.data;
}
async function appsLine(userId: string) {
  const apps = await connectedApps(userId);
  if (!apps.length) return '- none (connected apps are only available on the owner account)';
  return apps.map(a => `- ${a.name}: ${a.connected ? 'CONNECTED — use app steps, no key needed' : 'not connected'} (actions: ${a.actions.join(', ')})`).join('\n');
}

export function nextRunFrom(every: string | null | undefined, from = new Date()) {
  const h = every === 'HOURLY' ? 1 : every === 'WEEKLY' ? 168 : 24;
  return new Date(from.getTime() + h * 3600_000);
}

// ---------- API connections ----------
export async function saveConnection(userId: string, c: any, createdBy = 'user') {
  const name = String(c.name ?? '').trim().slice(0, 80);
  if (!name) throw new Error('Give the connection a name');
  const baseUrl = String(c.baseUrl ?? '').trim().replace(/\/+$/, '');
  await assertPublicUrl(baseUrl);
  const authType = AUTH_TYPES.includes(c.authType) ? c.authType : 'NONE';
  let defaultHeaders: any = c.defaultHeaders ?? null;
  if (typeof defaultHeaders === 'string') {
    if (!defaultHeaders.trim()) defaultHeaders = null;
    else { try { defaultHeaders = JSON.parse(defaultHeaders); } catch { throw new Error('Default headers must be JSON, e.g. {"Accept":"application/json"}'); } }
  }
  const secret = typeof c.secret === 'string' ? c.secret.trim() : '';
  if (secret && authType === 'CUSTOM_HEADERS') {
    let h: any; try { h = JSON.parse(secret); } catch { throw new Error('Secret headers must be JSON, e.g. {"X-Client-Id":"abc","X-Client-Secret":"xyz"}'); }
    if (!h || typeof h !== 'object' || Array.isArray(h) || !Object.keys(h).length) throw new Error('Add at least one secret header');
  }
  if (authType === 'OAUTH_CLIENT') {
    if (!c.authKeyName) throw new Error('Enter the token URL (where the site hands out access tokens)');
    await assertPublicUrl(String(c.authKeyName).trim());
    if (secret) {
      let o: any; try { o = JSON.parse(secret); } catch { throw new Error('Client details must be JSON, e.g. {"client_id":"...","client_secret":"..."}'); }
      if (!o?.client_id || !o?.client_secret) throw new Error('Client details need both client_id and client_secret');
    }
  }
  const data: any = { name, baseUrl, authType, authKeyName: c.authKeyName ? String(c.authKeyName).trim().slice(0, authType === 'OAUTH_CLIENT' ? 500 : 80) : null, defaultHeaders, notes: c.notes ? String(c.notes).slice(0, 2000) : null };
  if (secret) { data.secretCipher = encrypt(secret); data.secretLast4 = ['CUSTOM_HEADERS', 'OAUTH_CLIENT'].includes(authType) ? 'json' : secret.slice(-4); }
  if (c.clearSecret) { data.secretCipher = null; data.secretLast4 = null; }
  if (c.id) {
    const existing = await prisma.apiConnection.findFirst({ where: { id: String(c.id), userId } });
    if (!existing) throw new Error('Connection not found');
    oauthCache.delete(existing.id);
    return prisma.apiConnection.update({ where: { id: existing.id }, data });
  }
  return prisma.apiConnection.create({ data: { ...data, userId, createdBy } });
}

async function findConnection(userId: string, ref: string) {
  return prisma.apiConnection.findFirst({ where: { userId, OR: [{ id: ref }, { name: { equals: ref, mode: 'insensitive' } }] } });
}

// OAuth client-credentials tokens, cached in memory until shortly before they expire.
const oauthCache = new Map<string, { token: string; exp: number }>();
async function oauthToken(connId: string, tokenUrl: string, secret: string) {
  const hit = oauthCache.get(connId);
  if (hit && hit.exp > Date.now()) return hit.token;
  let o: any; try { o = JSON.parse(secret); } catch { throw new Error('Saved client details are not valid JSON'); }
  await assertPublicUrl(tokenUrl);
  const form = new URLSearchParams({ grant_type: 'client_credentials' });
  if (o.scope) form.set('scope', String(o.scope));
  if (o.audience) form.set('audience', String(o.audience));
  const res = await fetch(tokenUrl, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Authorization: `Basic ${Buffer.from(`${o.client_id}:${o.client_secret}`).toString('base64')}` },
    body: (form.set('client_id', String(o.client_id)), form.set('client_secret', String(o.client_secret)), form.toString()),
  });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok || !d.access_token) throw new Error(`Could not get an access token (HTTP ${res.status})${d.error_description || d.error ? ': ' + (d.error_description || d.error) : ''}`);
  oauthCache.set(connId, { token: d.access_token, exp: Date.now() + Math.max(60, Number(d.expires_in) || 3600) * 1000 - 60_000 });
  return d.access_token as string;
}

async function httpCall(userId: string, s: Step) {
  const method = String(s.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = { 'User-Agent': 'AICommandHub-Automations/1.0', Accept: 'application/json, text/plain, */*' };
  let url: URL;
  if (s.connection) {
    const c = await findConnection(userId, String(s.connection));
    if (!c) throw new Error(`No API connection called "${s.connection}" — add it in Tool Hub → Custom API`);
    const path = String(s.path ?? '');
    url = new URL(/^https?:\/\//i.test(path) ? path : `${c.baseUrl}${path && !path.startsWith('/') ? '/' : ''}${path}`);
    if (!url.toString().startsWith(c.baseUrl.split('?')[0]) && /^https?:\/\//i.test(path)) throw new Error('A connection step must stay on the connection\'s base URL');
    if (c.defaultHeaders && typeof c.defaultHeaders === 'object') for (const [k, v] of Object.entries(c.defaultHeaders as any)) headers[k] = String(v);
    const secret = c.secretCipher ? (() => { try { return decrypt(c.secretCipher!); } catch { return ''; } })() : '';
    if (c.authType !== 'NONE' && !secret) throw new Error(`The "${c.name}" connection has no key saved — add it in API Connections`);
    if (c.authType === 'BEARER') headers.Authorization = `Bearer ${secret}`;
    else if (c.authType === 'API_KEY_HEADER') headers[c.authKeyName || 'X-API-Key'] = secret;
    else if (c.authType === 'API_KEY_QUERY') url.searchParams.set(c.authKeyName || 'api_key', secret);
    else if (c.authType === 'BASIC') headers.Authorization = `Basic ${Buffer.from(secret.includes(':') ? secret : `${c.authKeyName ?? ''}:${secret}`).toString('base64')}`;
    else if (c.authType === 'CUSTOM_HEADERS') { try { for (const [k, v] of Object.entries(JSON.parse(secret))) headers[k] = String(v); } catch { throw new Error(`The "${c.name}" connection's secret headers are not valid JSON`); } }
    else if (c.authType === 'OAUTH_CLIENT') headers.Authorization = `Bearer ${await oauthToken(c.id, c.authKeyName || '', secret)}`;
  } else url = new URL(String(s.url));
  if (s.query && typeof s.query === 'object') for (const [k, v] of Object.entries(s.query)) url.searchParams.set(k, asText(v));
  if (s.headers && typeof s.headers === 'object') for (const [k, v] of Object.entries(s.headers)) headers[k] = asText(v);
  await assertPublicUrl(url.toString());
  let body: string | undefined;
  if (s.body !== undefined && s.body !== '' && !['GET', 'HEAD'].includes(method)) {
    if (typeof s.body === 'string') body = s.body;
    else { body = JSON.stringify(s.body); headers['Content-Type'] ??= 'application/json'; }
  }
  const t0 = Date.now();
  const res = await fetch(url, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  let text = '';
  if (res.body && method !== 'HEAD') {
    const reader = res.body.getReader(); const dec = new TextDecoder(); let n = 0;
    while (true) { const { done, value } = await reader.read(); if (done) break; n += value.length; text += dec.decode(value, { stream: true }); if (n > MAX_BODY) { reader.cancel().catch(() => {}); break; } }
  }
  let json: any = undefined;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  const safeUrl = new URL(url.toString());
  for (const k of [...safeUrl.searchParams.keys()]) if (/key|token|secret|password|sig/i.test(k)) safeUrl.searchParams.set(k, '***');
  return { status: res.status, ok: res.ok, ms: Date.now() - t0, url: `${method} ${safeUrl}`, text: text.slice(0, 20000), json };
}

export async function testConnection(userId: string, id: string, path = '') {
  const c = await prisma.apiConnection.findFirst({ where: { id, userId } });
  if (!c) throw new Error('Connection not found');
  const r = await httpCall(userId, { type: 'http', connection: c.id, method: 'GET', path });
  return { status: r.status, ok: r.ok, ms: r.ms, url: r.url, preview: r.text.slice(0, 1500) };
}

/** One-off API call for agents. Reads (GET) run straight away; writes return null so the caller can route them through approval. */
export async function callApiDirect(userId: string, c: { connection?: string; url?: string; method?: string; path?: string; query?: any; body?: any; headers?: any }) {
  const r = await httpCall(userId, { type: 'http', ...c, method: 'GET' });
  return `${r.url}\nHTTP ${r.status} (${r.ms} ms)\n\n${r.text.slice(0, 5000)}`;
}

// ---------- Running ----------
function compare(left: any, op: string, right: any) {
  const l = asText(left), r = asText(right);
  const nl = Number(l), nr = Number(r);
  const num = l !== '' && r !== '' && !isNaN(nl) && !isNaN(nr);
  // An empty list may render as "" — treat "", [], {} and null as the same "nothing" so `!= []` really checks for items.
  const blank = (x: string) => x === '' || x === '[]' || x === '{}' || x === 'null';
  const same = blank(l) && blank(r) ? true : num ? nl === nr : l === r;
  switch (op) {
    case '==': case '=': return same;
    case '!=': return !same;
    case '>': return num && nl > nr;
    case '<': return num && nl < nr;
    case '>=': return num && nl >= nr;
    case '<=': return num && nl <= nr;
    case 'contains': return l.toLowerCase().includes(r.toLowerCase());
    case 'exists': return !blank(l);
    case 'empty': return l === '' || l === 'null' || l === '[]' || l === '{}';
    default: throw new Error(`Unknown operator "${op}"`);
  }
}

async function runStep(userId: string, auto: { id: string; name: string }, s: Step, ctx: any, createdTasks: string[]) {
  const st = render(s, ctx) as Step;
  // Fail safely: required fields that came out empty stop the run (or skip this step) instead of passing junk along.
  if (Array.isArray(s.require) && s.require.length) {
    const src = s.type === 'set' && st.value && typeof st.value === 'object' ? st.value : st;
    const missing = s.require.map(String).filter((f: string) => isBlank(getPath(src, f)));
    if (missing.length) {
      const summary = `Missing ${missing.join(', ')} — ${s.onMissing === 'skip' ? 'step skipped' : 'run stopped safely'}`;
      return { out: { text: '', missing }, summary, ...(s.onMissing === 'skip' ? { skipped: true } : { stop: true }) };
    }
  }
  switch (s.type) {
    case 'http': {
      const r = await httpCall(userId, st);
      const out = { status: r.status, json: r.json, text: r.text };
      if (!r.ok) throw Object.assign(new Error(`${r.url} returned HTTP ${r.status}: ${r.text.slice(0, 300)}`), { output: out });
      return { out, summary: `${r.url} → ${r.status} (${r.ms} ms)` };
    }
    case 'app': {
      if (!isConnectorOwner(userId)) throw new Error('Connected-app steps are only available on the owner account');
      const out = await runAppsAction({ ...st, query: st.query != null ? asText(st.query) : undefined, days: st.days != null ? Number(st.days) : undefined, userId });
      if (/^(Error:|Unknown apps action)/.test(out) || /needs repo|is not one of the owner/.test(out.slice(0, 200))) throw Object.assign(new Error(out.replace(/^Error:\s*/, '').slice(0, 500)), { output: { text: out } });
      return { out: { text: out }, summary: `${APP_STEP_ACTIONS[s.action]?.service ?? 'App'} · ${APP_STEP_ACTIONS[s.action]?.label ?? s.action}: ${out.slice(0, 120)}` };
    }
    case 'ai': {
      const prompt = asText(st.prompt).slice(0, 30000);
      const res = await callLLM({ userId, modelTier: 'STANDARD', stream: false, maxTokens: 2000, messages: [{ role: 'system', content: `You are a step in the automation "${auto.name}". Reply with the result only${st.json ? ', as valid JSON with no code fences' : ''}. British English.` }, { role: 'user', content: prompt }] });
      if (!res.ok) throw new Error(await llmErrorMessage(res));
      const j: any = await res.json();
      const text: string = j?.choices?.[0]?.message?.content ?? '';
      const cost = estimateCost('STANDARD', prompt.length, text.length);
      await prisma.usageRecord.create({ data: { userId, model: 'automation', tokensIn: prompt.length, tokensOut: text.length, costEstimate: cost } }).catch(e => console.error('automation usage failed', e));
      let json: any;
      if (st.json) { try { json = JSON.parse(text.replace(/^```(?:json)?\s*|```\s*$/g, '')); } catch { /* keep text */ } }
      return { out: { text, json }, summary: text.slice(0, 160) };
    }
    case 'agent_task': {
      const agent = await prisma.agent.findFirst({ where: { userId, isOverseer: false, name: { equals: asText(st.agent), mode: 'insensitive' } } });
      if (!agent) throw new Error(`No agent called "${st.agent}"`);
      const t = await prisma.task.create({ data: { userId, title: asText(st.title).slice(0, 200), description: `${asText(st.description || st.title).slice(0, 20000)}\n\n(Created by automation "${auto.name}")`, priority: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(st.priority) ? st.priority : 'MEDIUM', agents: { create: { agentId: agent.id, role: 'lead' } } } });
      createdTasks.push(t.title);
      return { out: { taskId: t.id, text: t.title }, summary: `Task "${t.title}" queued for ${agent.name}` };
    }
    case 'condition': {
      const pass = compare(st.left, String(s.op ?? '=='), st.right);
      const skip = Math.max(0, Math.floor(Number(s.skip) || 0));
      const what = pass ? '' : skip ? ` — skipping the next ${skip} step${skip === 1 ? '' : 's'}` : ' — run stopped';
      const show = (v: any) => (isBlank(v) || asText(v) === '[]' ? '(empty)' : asText(v).slice(0, 60));
      const note = !pass && s.message ? `${asText(st.message).slice(0, 200)} — ` : '';
      return { out: { pass, text: String(pass) }, summary: `${note}${show(st.left)} ${s.op} ${show(st.right)} → ${pass}${what}`, stop: !pass && !skip, skipNext: !pass ? skip : 0 };
    }
    case 'set': return { out: { json: st.value, value: st.value, text: asText(st.value) }, summary: asText(st.value).slice(0, 160) };
    case 'email_draft': {
      if (s.forEach) {
        const raw = render(s.forEach, ctx);
        const items: any[] = (Array.isArray(raw) ? raw : []).slice(0, 50);
        if (!items.length) return { out: { text: 'No items to email', queued: 0 }, summary: 'No items in the list — nothing to draft', skipped: true };
        const results: string[] = []; let queued = 0; const blocked: string[] = [];
        for (const item of items) {
          const one = render({ to: s.to, subject: s.subject, body: s.body }, { ...ctx, item: typeof item === 'string' ? { email: item, company: 'your team' } : item });
          const msg = await requestEmail(userId, `Automation: ${auto.name}`, { to: asText(one.to), subject: asText(one.subject), body: asText(one.body) });
          results.push(msg);
          if (msg.startsWith('Queued')) queued++; else blocked.push(msg.slice(0, 160));
          if (/Daily limit reached/.test(msg)) break;
        }
        const summary = `${queued} of ${items.length} email${items.length === 1 ? '' : 's'} queued in Approvals${blocked.length ? ` · ${blocked.length} not queued: ${blocked[0]}` : ''}`;
        return { out: { text: results.join('\n'), queued, json: { queued, total: items.length, results } }, summary: summary.slice(0, 300), emailQueued: queued, emailBlocked: queued ? '' : blocked.join(' | ') };
      }
      const msg = await requestEmail(userId, `Automation: ${auto.name}`, { to: asText(st.to), subject: asText(st.subject), body: asText(st.body) });
      // Only a real queued approval counts — a duplicate, invalid address or limit must never look like success.
      const queued = msg.startsWith('Queued');
      return { out: { text: msg, queued }, summary: msg.slice(0, 160), emailQueued: queued, emailBlocked: queued ? '' : msg };
    }
    case 'find_prospects': {
      const { findProspects } = await import('./prospect-finder');
      const r = await findProspects(userId, { keywords: st.keywords, audience: asText(st.audience), area: asText(st.area), limit: Number(st.limit) || 25, exclude: asText(st.exclude), aiOnly: st.aiOnly === true || st.aiOnly === 'true' });
      return { out: { json: { list: r.list }, list: r.list, text: r.text }, summary: r.text.slice(0, 300) };
    }
    case 'tailor_emails': {
      const raw = render(s.forEach, ctx);
      const items: any[] = (Array.isArray(raw) ? raw : []).slice(0, 50).map(it => (typeof it === 'string' ? { email: it, company: it.split('@')[1] ?? it } : it)).filter(it => it && it.email);
      if (!items.length) return { out: { json: { list: [] }, list: [], text: 'No contacts to write to' }, summary: 'No contacts in the list — nothing to tailor', skipped: true };
      const r = await tailorEmails(userId, auto.name, items, s, ctx);
      if (!r.list.length) throw Object.assign(new Error(`Could not write any emails: ${r.failed.slice(0, 3).join(' | ')}`), { output: { json: { list: [] }, text: r.failed.join('\n') } });
      const summary = `Wrote ${r.list.length} bespoke email${r.list.length === 1 ? '' : 's'}${r.failed.length ? ` · ${r.failed.length} skipped (${r.failed[0]})` : ''}`;
      return { out: { json: { list: r.list }, list: r.list, text: r.list.map((x: any) => `To ${x.email} — ${x.subject}`).join('\n') }, summary: summary.slice(0, 300) };
    }
    case 'delay': {
      const sec = Math.min(10, Math.max(0, Number(st.seconds) || 0));
      await new Promise(r => setTimeout(r, sec * 1000));
      return { out: { text: `${sec}s` }, summary: `Waited ${sec}s` };
    }
  }
  throw new Error(`Unknown step type ${s.type}`);
}

/**
 * Plain, numbered account of a run for the AI fixer and agents: every step with what happened, the first step that
 * stopped/failed, and how many were skipped — so they fix the real cause instead of guessing from a truncated log.
 */
export function diagnoseRun(steps: Step[], log: any, status?: string | null, error?: string | null) {
  const lg: StepLog[] = Array.isArray(log) ? log : [];
  const byIdx = new Map(lg.map(l => [l.index, l]));
  const lines = steps.map((s, i) => {
    const l = byIdx.get(i);
    const head = `${i + 1}. ${s.name || `${s.type}_${i}`} [${s.type}]`;
    if (!l) return `${head} — NOT REACHED`;
    return `${head} — ${l.status.toUpperCase()}: ${String(l.summary ?? '').slice(0, 220)}${l.error ? ` | error: ${String(l.error).slice(0, 300)}` : ''}`;
  });
  const first = lg.find(l => l.status !== 'ok' && l.status !== 'skipped') ?? lg.find(l => l.status === 'skipped');
  const skipped = lg.filter(l => l.status === 'skipped').length;
  const reached = lg.filter(l => l.status === 'ok').length;
  return `DIAGNOSIS (status ${status ?? 'unknown'}): ${reached} of ${steps.length} steps ran OK, ${skipped} skipped, ${steps.length - lg.length} not reached.${first ? ` First problem: step ${first.index + 1} (${first.name}) — ${first.status}: ${String(first.summary ?? '').slice(0, 300)}` : ''}${error ? `
Run error: ${error.slice(0, 600)}` : ''}
STEP BY STEP (numbers change when steps are added or removed — always refer to steps by NAME):
${lines.join('\n')}`;
}

const FIX_RULES = `FIXING RULES:
- Find the FIRST step that stopped, failed or skipped the rest, and fix that cause. A run where a condition skipped most of the steps did NOT work, even if it says success.
- A kill switch / pause flag must let the run CONTINUE when it is off (false). Write it as a condition {"left":"{{steps.config.json.killSwitch}}","op":"!=","right":"true","skip":N} — never "== true", which skips everything when the switch is off.
- A condition CONTINUES when it is true and skips/stops when false. "empty" is true when the value IS empty, so to continue only when a list has items use {"op":"!=","right":"[]"} (or "exists" for text), never "empty".
- Never put "require" on optional or manual inputs (e.g. manual prospect lists that may be empty) — use || fallbacks to the next source, and only require data the next step truly cannot work without.
- Keep existing step names unchanged unless renaming is essential, and refer to steps by name, not number.
- Do not throw away working steps; change the smallest number of steps that fixes the cause.
- Emails go out ONLY through "email_draft" steps, which put each email in the owner's Approvals inbox. Never replace an email_draft with a set step, never fall back to the owner's own address or a placeholder like example.com as the recipient, and read real recipients from {{input.prospects}} (a list of {email, company}). If there is no real recipient, let the run halt and say so.`;

const describeSteps = (steps: Step[]) => steps.map((s, i) => `${i + 1}. ${s.type}${s.name ? ` (${s.name})` : ''}${s.type === 'http' ? `: ${String(s.method ?? 'GET').toUpperCase()} ${s.connection ? `${s.connection} ${s.path ?? ''}` : s.url}` : s.type === 'agent_task' ? `: ${s.agent} — ${s.title}` : s.type === 'email_draft' ? `: to ${s.to}` : s.type === 'tailor_emails' ? ': bespoke email per company, written from its website' : ''}`).join('\n');

// ---------- Bespoke outreach emails ----------
function pageText(html: string) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const desc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ?? '';
  const body = html.replace(/<(script|style|noscript|svg|nav|footer)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
  return `Title: ${title.trim()}\nDescription: ${desc.trim()}\nPage text: ${body.slice(0, 3000)}`;
}

/** Writes one bespoke email per contact from that contact's own website and the owner's brief. Nothing is sent here. */
export async function tailorEmails(userId: string, automationName: string, items: any[], s: Step, ctx: any) {
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }).catch(() => null);
  const maxWords = Math.min(250, Math.max(60, Number(s.maxWords) || 140));
  const list: any[] = []; const failed: string[] = [];
  const one = async (item: any) => {
    const brief = asText(render(s.instructions ?? '', { ...ctx, item })).slice(0, 4000);
    const sender = asText(render(s.sender ?? '', { ...ctx, item })) || owner?.name || '';
    let site = '';
    if (item.url) { const { fetchPage } = await import('./prospect-finder'); const p = await fetchPage(String(item.url), 8000, 300_000); if (p) site = pageText(p.html); }
    const optIn = !!item.note || item.kind === 'freelancer';
    const prompt = `Owner's instructions for this outreach:\n${brief || 'Introduce our service briefly and ask if they would like to hear more.'}\n\nContact: ${item.company || 'unknown company'} <${item.email}>${item.country ? `, country ${item.country}` : ''}${item.kind ? `, type ${item.kind}` : ''}\nWebsite: ${item.url || 'unknown'}\n${site ? `What their website says:\n${site}` : 'Their website could not be read — keep the personal part general and do not invent details.'}`;
    const system = `You write one bespoke cold email for the automation "${automationName}". Rules: British English; plain text, no markdown; at most ${maxWords} words in the body; open with something specific and TRUE from their website (what they do, a service, a client type, their location) so it is clearly written for this company; never invent facts, names, results or prices that are not in the instructions or on their site; follow the owner's instructions for the offer, tone and call to action; one clear, low-pressure call to action; greet by first name only if a person's name is clearly shown on their site, otherwise use "Hi there" or the company name; ${sender ? `sign off as ${sender}` : 'sign off warmly without inventing a name'}; end with a line saying they can reply STOP to not hear from us again.${optIn ? ' This contact may be a sole trader in a country where marketing emails need consent, so do NOT pitch: write a short, friendly note asking whether they would be happy to receive information about the offer, and nothing more.' : ''} Subject: short, specific to them, no clickbait, no ALL CAPS. Reply ONLY with JSON {"subject":"...","body":"..."} and no code fences.`;
    const res = await callLLM({ userId, modelTier: 'STANDARD', stream: false, maxTokens: 900, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] });
    if (!res.ok) throw new Error(await llmErrorMessage(res));
    const j: any = await res.json();
    const text: string = j?.choices?.[0]?.message?.content ?? '';
    await prisma.usageRecord.create({ data: { userId, model: 'automation', tokensIn: prompt.length + system.length, tokensOut: text.length, costEstimate: estimateCost('STANDARD', prompt.length + system.length, text.length) } }).catch(e => console.error('automation usage failed', e));
    let out: any;
    try { out = JSON.parse(text.replace(/^```(?:json)?\s*|```\s*$/g, '').trim()); } catch { const m = text.match(/\{[\s\S]*\}/); out = m ? JSON.parse(m[0]) : null; }
    const subject = asText(out?.subject).replace(/\s+/g, ' ').trim().slice(0, 150);
    const body = asText(out?.body).trim().slice(0, 5000);
    if (!subject || !body) throw new Error('the AI did not return a subject and body');
    return { ...item, subject, body, personalised: !!site };
  };
  // A few at a time so 50 contacts finish in minutes without hammering anyone.
  for (let i = 0; i < items.length; i += 5) {
    const batch = await Promise.allSettled(items.slice(i, i + 5).map(one));
    batch.forEach((r, k) => { if (r.status === 'fulfilled') list.push(r.value); else failed.push(`${items[i + k].email}: ${String(r.reason?.message ?? r.reason).slice(0, 120)}`); });
  }
  return { list, failed };
}

/** Standard outreach chain: find (or take the given) contacts → write a bespoke email for each → every email waits in Approvals. */
export function buildOutreachSteps(o: { audience?: string; area?: string; keywords?: string; limit?: number; aiOnly?: boolean; instructions?: string; sender?: string; maxWords?: number }): Step[] {
  return [
    { type: 'condition', name: 'need_search', left: '{{input.prospects || []}}', op: 'empty', right: '', skip: 1, message: 'Contacts were given to this run, so no search is needed' },
    { type: 'find_prospects', name: 'find_prospects', audience: o.audience || 'small businesses', area: o.area || 'english-speaking', keywords: o.keywords || 'AI automation, saving time', limit: Math.min(50, Math.max(1, Number(o.limit) || 25)), aiOnly: !!o.aiOnly },
    { type: 'set', name: 'prospects', value: { list: '{{input.prospects || steps.find_prospects.json.list || []}}' } },
    { type: 'condition', name: 'have_prospects', left: '{{steps.prospects.json.list}}', op: '!=', right: '[]', message: 'No new contacts were found this run' },
    { type: 'tailor_emails', name: 'tailor', forEach: '{{steps.prospects.json.list}}', instructions: String(o.instructions ?? '').slice(0, 4000), ...(o.sender ? { sender: o.sender } : {}), maxWords: Number(o.maxWords) || 140 },
    { type: 'email_draft', name: 'queue_emails', forEach: '{{steps.tailor.json.list}}', to: '{{item.email}}', subject: '{{item.subject}}', body: '{{item.body}}' },
  ];
}

/** Creates an outreach automation from the owner's brief (owner-owned, manual unless a schedule is chosen) and can start it. */
export async function createOutreachAutomation(userId: string, o: any, by = 'user') {
  const instructions = String(o.instructions ?? '').trim();
  if (instructions.length < 10) throw new Error('Write a short brief for the emails (what you offer, the tone and what you want them to do)');
  const trigger = o.trigger === 'SCHEDULE' ? 'SCHEDULE' : 'MANUAL';
  const a = await createAutomation(userId, {
    name: String(o.name || `Bespoke outreach — ${String(o.audience || 'small businesses').slice(0, 60)}`).slice(0, 120),
    description: `Finds ${o.audience || 'small businesses'} (${o.area || 'english-speaking'}), writes a bespoke email for each company from its own website, and queues every email in Approvals. Brief: ${instructions.slice(0, 600)}`,
    trigger, scheduleEvery: o.scheduleEvery, steps: buildOutreachSteps({ ...o, instructions }),
  }, 'user');
  let run: any = null;
  if (o.run) {
    const input = Array.isArray(o.prospects) && o.prospects.length ? { prospects: o.prospects.filter((p: any) => p && typeof p.email === 'string').slice(0, 50) } : {};
    run = await runAutomation(userId, a.id, { trigger: 'MANUAL', by, input, approved: true, background: true });
  }
  return { id: a.id, name: a.name, runId: run?.runId ?? null };
}

/**
 * Runs an automation. by='agent' runs that contain write requests, and any automation with requireApproval, stop at
 * an approval in the inbox first; the run continues automatically when the owner approves it.
 */
export async function runAutomation(userId: string, id: string, opts: { trigger?: string; input?: any; by?: string; approved?: boolean; runId?: string; background?: boolean } = {}) {
  const auto = await prisma.automation.findFirst({ where: { id, userId } });
  if (!auto) throw new Error('Automation not found');
  const steps = normaliseSteps(auto.steps);
  const trigger = opts.trigger ?? 'MANUAL';
  const input = opts.input ?? {};
  const run = opts.runId
    ? await prisma.automationRun.update({ where: { id: opts.runId }, data: { status: 'RUNNING', startedAt: new Date() } })
    : await prisma.automationRun.create({ data: { automationId: auto.id, userId, trigger, input } });

  const gate = !opts.approved && (auto.requireApproval || (opts.by === 'agent' && hasWriteSteps(steps)));
  if (gate) {
    const approval = await prisma.approval.create({ data: { userId, category: 'SENSITIVE_ACCESS', title: `Run automation: ${auto.name}`, agentName: opts.by === 'agent' ? 'Automations (agent request)' : 'Automations', description: `The automation "${auto.name}" wants to run${hasWriteSteps(steps) ? ' and will send data to (write to) a connected app' : ''}. Approve to run it now; reject to cancel.\n\nSteps:\n${describeSteps(steps)}${Object.keys(input).length ? `\n\nInput: ${JSON.stringify(input).slice(0, 1000)}` : ''}` } });
    await prisma.automationRun.update({ where: { id: run.id }, data: { status: 'NEEDS_APPROVAL', approvalId: approval.id } });
    await prisma.automation.update({ where: { id: auto.id }, data: { lastStatus: 'NEEDS_APPROVAL' } });
    return { runId: run.id, status: 'NEEDS_APPROVAL', log: [] as StepLog[], error: null as string | null };
  }

  const exec = executeRun(userId, auto, steps, run.id, input);
  if (opts.background) {
    // Return straight away so the page can watch each step light up; the run carries on in the background.
    exec.catch(e => console.error('automation background run failed', e));
    return { runId: run.id, status: 'RUNNING', log: [] as StepLog[], error: null as string | null };
  }
  return exec;
}

async function executeRun(userId: string, auto: { id: string; name: string }, steps: Step[], runId: string, input: any) {
  const ctx: any = { input, steps: {}, now: new Date().toISOString(), automation: { name: auto.name } };
  const log: StepLog[] = [];
  const createdTasks: string[] = [];
  let error: string | null = null;
  let stopped = false;
  let halted: string | null = null;
  let skipUntil = -1;
  let emailsQueued = 0;
  const emailsBlocked: string[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const t0 = Date.now();
    const name = s.name || `${s.type}_${i}`;
    if (i <= skipUntil) {
      const entry = { status: 'skipped', text: '' };
      ctx.steps[i] = entry; if (s.name) ctx.steps[s.name] = entry;
      log.push({ index: i, name, type: s.type, status: 'skipped', ms: 0, summary: 'Skipped by an earlier condition' });
      continue;
    }
    // Live progress + Stop button: save where we are and check whether the owner pressed Stop.
    const cur = await prisma.automationRun.update({ where: { id: runId }, data: { currentStep: i, log: [...log, { index: i, name, type: s.type, status: 'running', ms: 0, summary: 'Running…' }] as any }, select: { stopRequested: true } }).catch(() => null);
    if (cur?.stopRequested) { stopped = true; break; }
    try {
      const r: any = await runStep(userId, auto, s, ctx, createdTasks);
      const entry = { status: r.out?.status ?? 'ok', ...r.out };
      ctx.steps[i] = entry; if (s.name) ctx.steps[s.name] = entry;
      if (r.emailQueued) emailsQueued += Number(r.emailQueued);
      if (r.emailBlocked) emailsBlocked.push(`step ${i + 1} (${name}): ${r.emailBlocked}`);
      log.push({ index: i, name, type: s.type, status: r.stop ? 'stopped' : r.skipped ? 'skipped' : r.emailBlocked ? 'warn' : 'ok', ms: Date.now() - t0, summary: r.summary, output: asText(r.out?.json ?? r.out?.text).slice(0, 2000) });
      if (r.skipNext) {
        skipUntil = i + r.skipNext;
        // A condition that skips everything left means the job did not actually run — never report that as a success.
        if (skipUntil >= steps.length - 1 && i < steps.length - 1) halted = `Halted at step ${i + 1} (${name}): the condition was false and skipped all ${steps.length - 1 - i} remaining steps — ${r.summary}`.slice(0, 2000);
      }
      if (r.stop) { halted = `Halted at step ${i + 1} (${name}): ${r.summary}`.slice(0, 2000); break; }
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      const entry = { status: 'error', error: msg, ...(e?.output ?? {}) };
      ctx.steps[i] = entry; if (s.name) ctx.steps[s.name] = entry;
      log.push({ index: i, name, type: s.type, status: 'error', ms: Date.now() - t0, summary: msg.slice(0, 200), error: msg.slice(0, 2000), output: e?.output ? asText(e.output.json ?? e.output.text).slice(0, 2000) : undefined });
      if (!s.continueOnError) { error = `Step ${i + 1} (${name}) failed: ${msg}`.slice(0, 2000); break; }
    }
  }
  // Email steps ran but not one email reached the Approvals inbox: the job did not do its work.
  if (!stopped && !error && !halted && emailsBlocked.length && !emailsQueued) halted = `No email reached your Approvals inbox — ${emailsBlocked.join(' | ')}`.slice(0, 2000);
  const status = stopped ? 'STOPPED' : error ? 'FAILED' : halted ? 'HALTED' : 'SUCCESS';
  if (stopped) error = 'Stopped by the owner';
  else if (!error && halted) error = halted;
  else if (!error) {
    const skipped = log.filter(l => l.status === 'skipped').length;
    if (skipped * 2 >= steps.length) error = `Warning: ${skipped} of ${steps.length} steps were skipped by conditions — check the conditions are the right way round.`;
    if (emailsBlocked.length) error = `${error ? `${error} ` : ''}Warning: ${emailsBlocked.length} email(s) were not queued — ${emailsBlocked.join(' | ')}`.slice(0, 2000);
  }
  await prisma.automationRun.update({ where: { id: runId }, data: { status, log: log as any, error, finishedAt: new Date(), currentStep: null } });
  await prisma.automation.update({ where: { id: auto.id }, data: { lastRunAt: new Date(), lastStatus: status } });
  await prisma.activityLog.create({ data: { userId, action: 'automation_run', details: `${auto.name} — ${status}${error ? `: ${error.slice(0, 200)}` : ''}` } }).catch(() => {});
  if (createdTasks.length) {
    const { continueWork } = await import('./workspace');
    continueWork(userId, `with ${createdTasks.length} task(s) from automation "${auto.name.slice(0, 60)}"`);
  }
  return { runId, status, log, error };
}

/** Owner pressed Stop: the run halts before its next step (a step already in progress finishes first). */
export async function stopRun(userId: string, runId: string) {
  const r = await prisma.automationRun.findFirst({ where: { id: runId, userId } });
  if (!r) throw new Error('Run not found');
  if (r.status === 'NEEDS_APPROVAL') {
    await prisma.automationRun.update({ where: { id: r.id }, data: { status: 'STOPPED', error: 'Stopped by the owner', finishedAt: new Date() } });
    await prisma.automation.update({ where: { id: r.automationId }, data: { lastStatus: 'STOPPED' } });
    if (r.approvalId) await prisma.approval.updateMany({ where: { id: r.approvalId, status: 'PENDING' }, data: { status: 'REJECTED' } }).catch(() => {});
    return;
  }
  if (r.status !== 'RUNNING') return;
  await prisma.automationRun.update({ where: { id: r.id }, data: { stopRequested: true } });
  // A run whose server process died never finishes on its own: close it if nothing has changed for 10 minutes.
  if (Date.now() - r.startedAt.getTime() > 600_000) await prisma.automationRun.update({ where: { id: r.id }, data: { status: 'STOPPED', error: 'Stopped by the owner', finishedAt: new Date() } });
}

/** Called when an automation-run approval is decided in the inbox. */
export async function handleAutomationDecision(approvalId: string, status: 'APPROVED' | 'REJECTED') {
  const run = await prisma.automationRun.findFirst({ where: { approvalId, status: 'NEEDS_APPROVAL' } });
  if (!run) return;
  if (status === 'APPROVED') await runAutomation(run.userId, run.automationId, { runId: run.id, approved: true, input: run.input ?? {}, trigger: run.trigger });
  else {
    await prisma.automationRun.update({ where: { id: run.id }, data: { status: 'FAILED', error: 'Rejected by the owner', finishedAt: new Date() } });
    await prisma.automation.update({ where: { id: run.automationId }, data: { lastStatus: 'REJECTED' } });
  }
}

/** Runs active scheduled automations that are due (max 5 per tick). There is no server cron: this runs on dashboard ticks and carry-on sessions. */
export async function runDueAutomations(userId: string): Promise<string[]> {
  const now = new Date();
  const due = await prisma.automation.findMany({ where: { userId, isActive: true, trigger: 'SCHEDULE', OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }] }, take: 5 });
  const out: string[] = [];
  for (const a of due) {
    // Claim it first so two ticks never run it twice.
    const claimed = await prisma.automation.updateMany({ where: { id: a.id, nextRunAt: a.nextRunAt }, data: { nextRunAt: nextRunFrom(a.scheduleEvery, now) } });
    if (!claimed.count) continue;
    const r = await runAutomation(userId, a.id, { trigger: 'SCHEDULE', by: 'schedule' }).catch(e => ({ status: 'FAILED', error: e?.message }));
    out.push(`${a.name}: ${r.status}`);
  }
  return out;
}

export async function createAutomation(userId: string, b: any, createdBy = 'user') {
  const name = String(b.name ?? '').trim().slice(0, 120);
  if (!name) throw new Error('Give the automation a name');
  const steps = assertWiring(normaliseSteps(b.steps));
  const trigger = TRIGGERS.includes(b.trigger) ? b.trigger : 'MANUAL';
  const scheduleEvery = trigger === 'SCHEDULE' ? (SCHEDULES.includes(b.scheduleEvery) ? b.scheduleEvery : 'DAILY') : null;
  const created = await prisma.automation.create({
    data: {
      userId, name, description: b.description ? String(b.description).slice(0, 2000) : null, trigger, scheduleEvery, steps: steps as any,
      webhookToken: crypto.randomBytes(18).toString('base64url'),
      // Agent-built automations stay off (no schedule/webhook firing) until the owner switches them on.
      isActive: createdBy === 'user' ? b.isActive !== false : false,
      requireApproval: !!b.requireApproval, createdBy,
      nextRunAt: trigger === 'SCHEDULE' ? nextRunFrom(scheduleEvery) : null,
    },
  });
  return created;
}

// ---------- Version history (the agents' memory of every setup) ----------
type AutoRow = { id: string; userId: string; name: string; description: string | null; trigger: string; scheduleEvery: string | null; steps: any; isActive: boolean; requireApproval: boolean };

/** Saves a copy of the automation as it is right now. Called before every change, so any earlier setup can be restored. */
export async function snapshotAutomation(a: AutoRow, changedBy: string, reason?: string | null) {
  const last = await prisma.automationVersion.findFirst({ where: { automationId: a.id }, orderBy: { version: 'desc' }, select: { version: true } });
  return prisma.automationVersion.create({ data: {
    automationId: a.id, userId: a.userId, version: (last?.version ?? 0) + 1, name: a.name, description: a.description, trigger: a.trigger,
    scheduleEvery: a.scheduleEvery, steps: (a.steps ?? []) as any, isActive: a.isActive, requireApproval: a.requireApproval,
    changedBy: String(changedBy || 'user').slice(0, 120), reason: reason ? String(reason).slice(0, 2000) : null,
  } });
}

export async function listVersions(userId: string, automationId: string, take = 50) {
  const vs = await prisma.automationVersion.findMany({ where: { userId, automationId }, orderBy: { version: 'desc' }, take });
  return vs.map(v => ({ ...v, stepNames: normaliseSteps(v.steps).map(s => s.name ?? s.type) }));
}

/** Puts an earlier version back. The current setup is saved first, so a restore can itself be undone. */
export async function restoreVersion(userId: string, automationId: string, ref: { versionId?: string; version?: number }, by = 'user') {
  const a = await prisma.automation.findFirst({ where: { id: automationId, userId } });
  if (!a) throw new Error('Automation not found');
  const v = await prisma.automationVersion.findFirst({ where: { automationId, userId, ...(ref.versionId ? { id: ref.versionId } : { version: Number(ref.version) }) } });
  if (!v) throw new Error('That version was not found — use the version history to see the numbers');
  await snapshotAutomation(a, by, `Saved automatically before restoring version ${v.version}`);
  const data: any = { name: v.name, description: v.description, trigger: v.trigger, scheduleEvery: v.scheduleEvery, steps: v.steps as any };
  data.nextRunAt = v.trigger === 'SCHEDULE' ? nextRunFrom(v.scheduleEvery) : null;
  // Only the owner's restore brings back the on/off setting; an agent restore never switches an automation on.
  if (by === 'user') { data.isActive = v.isActive; data.requireApproval = v.requireApproval; }
  else if (hasWriteSteps(normaliseSteps(v.steps)) && !hasWriteSteps(normaliseSteps(a.steps))) data.isActive = false;
  const dupe = await prisma.automation.findFirst({ where: { userId, name: v.name, NOT: { id: a.id } }, select: { id: true } });
  if (dupe) data.name = a.name;
  const updated = await prisma.automation.update({ where: { id: a.id }, data });
  return { automation: updated, restored: v.version };
}

/** True when the owner asked an agent to fix this automation ("Advise the agent") in the last 2 days and that task is still open. */
async function ownerAskedForFix(userId: string, automationId: string) {
  const t = await prisma.task.findFirst({ where: {
    userId, status: { in: ['QUEUED', 'IN_PROGRESS'] }, createdAt: { gte: new Date(Date.now() - 2 * 86400000) },
    AND: [{ description: { contains: `(id=${automationId})` } }, { description: { contains: "OWNER'S ADVICE:" } }],
  }, select: { id: true } });
  return !!t;
}

export async function updateAutomation(userId: string, b: any, by = 'user') {
  const a = await prisma.automation.findFirst({ where: { id: String(b.id ?? ''), userId } });
  if (!a) throw new Error('Automation not found');
  const data: any = {};
  if (b.name) data.name = String(b.name).trim().slice(0, 120);
  if (b.description !== undefined) data.description = b.description ? String(b.description).slice(0, 2000) : null;
  if (b.steps !== undefined) data.steps = assertWiring(normaliseSteps(b.steps));
  if (TRIGGERS.includes(b.trigger)) data.trigger = b.trigger;
  const trigger = data.trigger ?? a.trigger;
  if (trigger === 'SCHEDULE') {
    data.scheduleEvery = SCHEDULES.includes(b.scheduleEvery) ? b.scheduleEvery : a.scheduleEvery ?? 'DAILY';
    if (data.scheduleEvery !== a.scheduleEvery || a.trigger !== 'SCHEDULE') data.nextRunAt = nextRunFrom(data.scheduleEvery);
  } else { data.scheduleEvery = null; data.nextRunAt = null; }
  if (by === 'user') {
    if (typeof b.isActive === 'boolean') data.isActive = b.isActive;
    if (typeof b.requireApproval === 'boolean') data.requireApproval = b.requireApproval;
  } else if (data.steps && hasWriteSteps(data.steps) && !hasWriteSteps(normaliseSteps(a.steps))) {
    // An agent added write requests to a live automation: switch it off until the owner checks it.
    data.isActive = false;
  }
  const changesSetup = ['name', 'description', 'steps', 'trigger', 'scheduleEvery'].some(k => k in data && JSON.stringify(data[k]) !== JSON.stringify((a as any)[k]));
  if (changesSetup && by !== 'user' && a.createdBy === 'user' && !(await ownerAskedForFix(userId, a.id))) {
    throw new Error(`"${a.name}" was built by the owner, so agents may not change it without his say-so. Nothing was changed. Write up the change you recommend in your report; the owner can apply it himself, or ask you to with "Advise the agent" on the automation's page.`);
  }
  if (changesSetup) await snapshotAutomation(a, by, b.reason ? String(b.reason) : by === 'user' ? 'Edited by the owner' : 'Changed by an agent');
  return prisma.automation.update({ where: { id: a.id }, data });
}

// ---------- AI build / fix ----------
async function connectionList(userId: string) {
  const cs = await prisma.apiConnection.findMany({ where: { userId }, orderBy: { name: 'asc' } });
  return cs.map(c => `- "${c.name}": ${c.baseUrl} (auth ${c.authType}${c.secretLast4 ? ', key saved' : c.authType !== 'NONE' ? ', NO KEY YET' : ''})${c.notes ? ` — ${c.notes.slice(0, 200)}` : ''}`).join('\n') || '- none yet';
}

function parseJson(text: string) {
  const block = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(block.trim());
}

/** Asks for steps, then checks the wiring; if a step points at a missing/later step it sends the problems back once. */
async function askSteps(userId: string, system: string, user: string) {
  let out = await askJson(userId, system, user);
  out.steps = normaliseSteps(out.steps);
  let issues = lintSteps(out.steps);
  if (issues.length) {
    const retry = await askJson(userId, system, `${user}\n\nYOUR PREVIOUS ANSWER:\n${JSON.stringify(out).slice(0, 30000)}\n\nIT HAS THESE WIRING PROBLEMS — return the FULL corrected JSON. Re-check EVERY later step that reads from a step you changed or renamed:\n- ${issues.join('\n- ')}`);
    retry.steps = normaliseSteps(retry.steps);
    out = retry;
    issues = lintSteps(out.steps);
  }
  return { out, issues };
}

async function askJson(userId: string, system: string, user: string) {
  const res = await callLLM({ userId, modelTier: 'STANDARD', stream: false, maxTokens: 12000, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] });
  if (!res.ok) throw new Error(await llmErrorMessage(res));
  const j: any = await res.json();
  const text: string = j?.choices?.[0]?.message?.content ?? '';
  try { return parseJson(text); } catch { throw new Error('The AI did not return valid JSON — try describing it again'); }
}

export async function aiBuild(userId: string, prompt: string) {
  const agents = await prisma.agent.findMany({ where: { userId, isOverseer: false }, select: { name: true }, orderBy: { name: 'asc' } });
  const { out, issues } = await askSteps(userId,
    `You design automations (like n8n workflows) for AI Command Hub. Return ONLY a JSON object: {"name":"...","description":"...","trigger":"MANUAL|SCHEDULE|WEBHOOK","scheduleEvery":"HOURLY|DAILY|WEEKLY|null","steps":[...]}.\n\n${STEP_GUIDE}\n\nALREADY-CONNECTED APPS (use "app" steps for these — they need NO API key and NO connection):\n${await appsLine(userId)}\n\nAPI connections available (use these exact names; only for apps NOT in the connected list above. If the app the user mentions is not listed anywhere, still use a sensible connection name and say in the description that it must be added in API Connections):\n${await connectionList(userId)}\n\nAgents: ${agents.map(a => a.name).join(', ') || 'none'}\nUse as many steps as the job needs (up to ${MAX_STEPS}). Never include API keys in steps — keys live in the connection.`,
    prompt.slice(0, 20000));
  if (issues.length) out.warnings = issues;
  return out;
}

export async function aiFix(userId: string, runId: string, advice?: string) {
  const run = await prisma.automationRun.findFirst({ where: { id: runId, userId }, include: { automation: true } });
  if (!run) throw new Error('Run not found');
  const { out, issues } = await askSteps(userId,
    `You fix broken automations for AI Command Hub. Return ONLY a JSON object: {"explanation":"<plain British English: what went wrong and what you changed, or what the owner must do, e.g. add a key>","steps":[...corrected steps...]}.\nWhen you change or rename a step, trace EVERY later step that reads from it ({{steps.<name>...}} / {{steps.<n>...}}) and update those too — a fix must never leave a later step reading a missing or changed field. Use "set" steps with || fallbacks to merge values into concrete fields, and "require" (or a condition with "skip") so missing data stops or bypasses later steps instead of producing unusable output.\n\n${FIX_RULES}\n\n${STEP_GUIDE}\n\nALREADY-CONNECTED APPS (no key needed — prefer "app" steps for these over http steps that need a key):\n${await appsLine(userId)}\n\nAPI connections:\n${await connectionList(userId)}`,
    `Automation "${run.automation.name}"\n\n${diagnoseRun(normaliseSteps(run.automation.steps), run.log, run.status, run.error).slice(0, 14000)}\n\nRun input: ${JSON.stringify(run.input ?? {}).slice(0, 1500)}\n\nCurrent steps (JSON, in order):\n${JSON.stringify(run.automation.steps, null, 1).slice(0, 40000)}${advice ? `\n\nTHE OWNER'S ADVICE (follow it):\n${advice.slice(0, 4000)}` : ''}`);
  if (issues.length) out.explanation = `${out.explanation ?? ''}\n\nStill needs checking:\n- ${issues.join('\n- ')}`.trim();
  return out as { explanation: string; steps: Step[] };
}

// ---------- Suggestions for the business ----------
/** Saves an automation proposed by an agent or the AI. It is switched off and marked suggested until the owner accepts it. */
export async function saveSuggestion(userId: string, b: any, by: string) {
  const name = String(b.name ?? '').trim().slice(0, 120);
  if (!name) throw new Error('A suggestion needs a name');
  const dupe = await prisma.automation.findFirst({ where: { userId, name: { equals: name, mode: 'insensitive' } } });
  if (dupe) return null;
  const a = await createAutomation(userId, b, by === 'user' ? 'AI suggestion' : by);
  return prisma.automation.update({ where: { id: a.id }, data: { suggested: true, isActive: false, suggestionReason: b.reason ? String(b.reason).slice(0, 2000) : null } });
}

/** Looks at the business, the connected apps, API connections and agents, and proposes automations the owner should have. */
export async function suggestAutomations(userId: string, by = 'user', focus = '') {
  const [business, agents, autos] = await Promise.all([
    prisma.business.findFirst({ where: { userId, isActive: true } }),
    prisma.agent.findMany({ where: { userId, isOverseer: false }, select: { name: true, role: true }, orderBy: { name: 'asc' } }),
    prisma.automation.findMany({ where: { userId }, select: { name: true, description: true } }),
  ]);
  const out = await askJson(userId,
    `You are a business-automation consultant for AI Command Hub. Suggest 3 to 6 automations that would save the owner real time or bring in revenue for THIS business. Prefer the already-connected apps (no key needed), then existing API connections. Each must be practical and specific, not generic. Return ONLY a JSON object: {"suggestions":[{"name":"...","reason":"<one or two sentences: why this business needs it and what it saves>","description":"...","trigger":"MANUAL|SCHEDULE|WEBHOOK","scheduleEvery":"HOURLY|DAILY|WEEKLY|null","steps":[...]}]}. Never include steps that pay, publish or contact customers directly — emails must be email_draft steps (they wait for approval).\n\n${STEP_GUIDE}\n\nALREADY-CONNECTED APPS:\n${await appsLine(userId)}\n\nAPI connections:\n${await connectionList(userId)}\n\nAgents: ${agents.map(a => `${a.name} (${a.role})`).join(', ') || 'none'}`,
    `Business: ${business ? `${business.name} — ${business.description ?? ''}${business.goal ? ` Goal: ${business.goal}` : ''}` : 'not set (the owner runs AI Command Hub and DGT Destination)'}\nAutomations they already have (do not repeat): ${autos.map(a => a.name).join('; ') || 'none'}${focus ? `\nFocus: ${focus.slice(0, 2000)}` : ''}`);
  const saved: string[] = [];
  for (const s of Array.isArray(out?.suggestions) ? out.suggestions.slice(0, 6) : []) {
    try { const a = await saveSuggestion(userId, s, by); if (a) saved.push(a.name); } catch (e: any) { console.error('suggestion skipped', e?.message); }
  }
  return saved;
}

/** Owner's "Advise the agent" box: hands the automation to an agent as a task to fix, with the owner's advice. */
export async function adviseAgent(userId: string, automationId: string, agentId: string, advice: string) {
  const a = await prisma.automation.findFirst({ where: { id: automationId, userId }, include: { runs: { orderBy: { startedAt: 'desc' }, take: 1 } } });
  if (!a) throw new Error('Automation not found');
  const agent = await prisma.agent.findFirst({ where: { id: agentId, userId, isOverseer: false } });
  if (!agent) throw new Error('Choose an agent');
  if (!advice.trim()) throw new Error('Write your advice for the agent');
  const last = a.runs[0];
  const diag = last ? diagnoseRun(normaliseSteps(a.steps), last.log, last.status, last.error).slice(0, 8000) : 'Never run yet.';
  const t = await prisma.task.create({ data: {
    userId, title: `Fix automation: ${a.name}`.slice(0, 200), priority: 'HIGH',
    description: `The owner wants you to fix or improve the automation "${a.name}" (id=${a.id}).\n\nOWNER'S ADVICE:\n${advice.slice(0, 4000)}\n\nLAST RUN:\n${diag}\n\n${FIX_RULES}\n\nCurrent steps:\n${JSON.stringify(a.steps).slice(0, 20000)}\n\nUse the automation tool yourself: {"tool":"automation","action":"fix","id":"${a.id}","steps":[...corrected steps...]} (or "advice" instead of steps to let the AI repair it), then {"tool":"automation","action":"run","id":"${a.id}"} to test it. Use "app" steps for the owner's already-connected apps (no key needed). Report what you changed.`,
    agents: { create: { agentId: agent.id, role: 'lead' } },
  } });
  const { continueWork } = await import('./workspace');
  continueWork(userId, `to fix automation "${a.name.slice(0, 60)}"`);
  return t;
}

// ---------- Snapshot for the Overseer ----------
export async function automationsSnapshot(userId: string) {
  const [cs, autos] = await Promise.all([
    prisma.apiConnection.findMany({ where: { userId }, orderBy: { name: 'asc' }, take: 40 }),
    prisma.automation.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 40, include: { runs: { orderBy: { startedAt: 'desc' }, take: 1 }, _count: { select: { versions: true } } } }),
  ]);
  const apps = (await connectedApps(userId).catch(() => [])).filter(a => a.connected).map(a => a.name);
  const appsTxt = `ALREADY-CONNECTED APPS (usable in automations with "app" steps, no key needed): ${apps.join(', ') || 'none'}`;
  if (!cs.length && !autos.length) return `${appsTxt}\nAUTOMATIONS: none yet. API CONNECTIONS: none yet.`;
  return `${appsTxt}\nAPI CONNECTIONS (${cs.length}; keys are hidden):\n${cs.map(c => `- "${c.name}" ${c.baseUrl} auth=${c.authType}${c.authType !== 'NONE' && !c.secretLast4 ? ' (NO KEY — owner must add it)' : ''}`).join('\n') || '- none'}\nAUTOMATIONS (${autos.length}):\n${autos.map(a => `- id=${a.id} | "${a.name}" | ${a.trigger}${a.scheduleEvery ? `/${a.scheduleEvery}` : ''} | active=${a.isActive}${a.suggested ? ' | SUGGESTED (waiting for the owner to accept)' : ''} | last=${a.lastStatus ?? 'never run'}${a._count.versions ? ` | ${a._count.versions} earlier version(s) saved` : ''}${a.runs[0]?.error ? ` | error: ${a.runs[0].error.slice(0, 200)}` : ''}`).join('\n') || '- none'}\nVERSION HISTORY: every change to an automation (by anyone) saves the previous setup. Agents use the automation tool's history and restore actions to see or put back any earlier setup — never say a previous setup cannot be remembered.`;
}

// ---------- Agent tool ----------
/** The agents' "automation" tool. Agents can build, test and fix automations; anything that writes to an app waits for the owner. */
export async function automationTool(userId: string, agentName: string, call: any): Promise<string> {
  const action = String(call.action ?? '');
  const findId = async () => {
    const ref = String(call.id ?? call.name ?? '').trim();
    const a = await prisma.automation.findFirst({ where: { userId, OR: [{ id: ref }, { name: ref }] } });
    if (!a) throw new Error(`No automation "${ref}" — use action list to see the ids`);
    return a.id;
  };
  if (action === 'list') return `${await automationsSnapshot(userId)}\n\nSTEP FORMAT:\n${STEP_GUIDE}`;
  if (action === 'create') {
    const a = await createAutomation(userId, call, agentName);
    return `Created automation "${a.name}" (id=${a.id}). It stays switched off for schedules/webhooks until the owner turns it on in Automations. Test it now with action run.`;
  }
  if (action === 'run') {
    const r = await runAutomation(userId, await findId(), { trigger: 'MANUAL', by: 'agent', input: call.input ?? {} });
    if (r.status === 'NEEDS_APPROVAL') return 'This run sends data to a connected app, so it is waiting for the owner\'s approval in the Approvals inbox. It will run automatically once approved.';
    return `Run ${r.status}${r.status === 'HALTED' ? ' (the job did NOT complete — fix the step named below)' : ''}${r.error ? `: ${r.error}` : ''}\n${r.log.map(l => `${l.index + 1}. ${l.name} [${l.status}] ${l.summary}${l.output ? `\n   ${String(l.output).slice(0, 600)}` : ''}`).join('\n')}`;
  }
  if (action === 'fix') {
    if (!call.steps) {
      const last = await prisma.automationRun.findFirst({ where: { userId, automationId: await findId(), ...(call.advice ? {} : { status: { in: ['FAILED', 'HALTED'] } }) }, orderBy: { startedAt: 'desc' } });
      if (!last) return 'No failed run to fix. Send "steps" with the corrected list to replace the steps.';
      const f = await aiFix(userId, last.id, call.advice ? String(call.advice) : undefined);
      await updateAutomation(userId, { id: last.automationId, steps: f.steps, reason: call.reason || `AI fix: ${String(f.explanation ?? '').slice(0, 300)}` }, agentName);
      return `Fixed and saved: ${f.explanation}\nThe previous setup was saved in version history (action history / restore to undo). Run it again with action run to check.`;
    }
    const a = await updateAutomation(userId, { id: await findId(), steps: call.steps, name: call.newName, description: call.description, reason: call.reason || 'Agent fix (no reason given)' }, agentName);
    return `Updated "${a.name}". The previous setup was saved in version history (action history / restore to undo).${!a.isActive ? ' It is switched off until the owner turns it on.' : ''} Run it again with action run to check.`;
  }
  if (action === 'history') {
    const id = await findId();
    const vs = await listVersions(userId, id, 30);
    if (!vs.length) return 'No earlier versions saved yet — the current setup is the only one.';
    const full = call.version !== undefined ? vs.find(v => v.version === Number(call.version)) : null;
    if (full) return `Version ${full.version} (saved ${full.createdAt.toISOString().slice(0, 16).replace('T', ' ')} before a change by ${full.changedBy}${full.reason ? ` — ${full.reason}` : ''}):\nname: ${full.name}\ntrigger: ${full.trigger}${full.scheduleEvery ? `/${full.scheduleEvery}` : ''}\nsteps:\n${JSON.stringify(full.steps, null, 1).slice(0, 30000)}`;
    return `VERSION HISTORY for id=${id} (each version is the setup as it was BEFORE the change listed; newest first):\n${vs.map(v => `v${v.version} | ${v.createdAt.toISOString().slice(0, 16).replace('T', ' ')} | replaced by ${v.changedBy}${v.reason ? ` (${v.reason.slice(0, 150)})` : ''} | ${v.stepNames.length} steps: ${v.stepNames.join(', ').slice(0, 400)}`).join('\n')}\n\nSee one in full: {"tool":"automation","action":"history","id":"${id}","version":N}. Put one back: {"tool":"automation","action":"restore","id":"${id}","version":N,"reason":"..."}`;
  }
  if (action === 'restore') {
    if (call.version === undefined && !call.versionId) return 'Say which version to restore: "version": N (see action history).';
    const r = await restoreVersion(userId, await findId(), { version: call.version !== undefined ? Number(call.version) : undefined, versionId: call.versionId }, agentName);
    return `Restored "${r.automation.name}" to version ${r.restored}. The setup it replaced was saved too, so this can be undone. Run it with action run to check.`;
  }
  if (action === 'call_api') return callApiDirect(userId, { connection: call.connection, url: call.url, path: call.path, query: call.query });
  if (action === 'suggest') {
    if (Array.isArray(call.steps) || call.name) {
      const a = await saveSuggestion(userId, call, agentName);
      return a ? `Suggested "${a.name}" to the owner (shown under "Suggested for your business" on the Automations page; switched off until accepted).` : 'An automation with that name already exists.';
    }
    const names = await suggestAutomations(userId, agentName, String(call.focus ?? ''));
    return names.length ? `Suggested ${names.length} automation(s) to the owner: ${names.join('; ')}. They wait under "Suggested for your business" until accepted.` : 'No new suggestions (they may already exist).';
  }
  return 'Unknown action. Use list, create, run, fix, history, restore, suggest or call_api.';
}
