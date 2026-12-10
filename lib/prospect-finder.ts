import { assertPublicUrl } from './automations';
import { callLLM } from './llm';
import { prisma } from './db';

/**
 * Finds real businesses to contact: searches the web (DuckDuckGo, then Bing) and asks the AI for well-known matching
 * businesses, then opens each website (home + contact pages) and keeps only email addresses actually published there.
 * Nothing is ever guessed — an address is only returned if it was found on the business's own live page.
 */

export type Prospect = { email: string; company: string; url: string; kind?: 'business' | 'freelancer'; country?: string; aiInterest?: boolean; note?: string };

const WEBMAIL = /@(gmail|googlemail|outlook|hotmail|live|btinternet|yahoo|icloud|me|aol|protonmail|proton)\./;
const AI_SIGNAL = /\b(AI|A\.I\.|artificial intelligence|ChatGPT|GPT-?\d|machine learning|LLM|automation|automate|no-code|low-code|Zapier|Make\.com|chatbot)\b/;
const FREELANCE_SIGNAL = /\b(freelanc\w*|self-employed|sole trader|independent (designer|consultant|developer|copywriter)|hire me|available for (work|hire|projects)|i'm a|i am a|my clients|work with me)\b/i;
// Countries where cold email to an individual / sole trader normally needs prior consent (UK & EU PECR/GDPR, Australia, New Zealand, Canada).
const CONSENT_COUNTRIES = new Set(['GB', 'IE', 'AU', 'NZ', 'CA', 'DE', 'AT', 'CH', 'FR', 'BE', 'NL', 'ES', 'PT', 'IT', 'SE', 'DK', 'NO', 'FI', 'PL', 'CZ', 'EE', 'LT', 'GR', 'MT', 'LU', 'HU', 'RO']);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SKIP_HOSTS = /(^|\.)(linkedin|facebook|instagram|twitter|x|tiktok|youtube|pinterest|yell|wikipedia|duckduckgo|google|bing|microsoft|clutch|designrush|sortlist|goodfirms|trustpilot|glassdoor|indeed|reddit|medium|quora|amazon|ebay|gov|nhs|bbc|theguardian|mlb|yelp|checkatrade|companieshouse|find-and-update|endole|bark|upcity|themanifest|agencyspotter|dribbble|behance|apple|wordpress|wix|squarespace|github)\.[a-z.]+$/i;
const BAD_EMAIL = /(example\.|domain\.|yourdomain|email\.com$|sentry|wixpress|noreply|no-reply|donotreply|@2x|\.(png|jpe?g|gif|webp|svg|css|js)$|u003e|privacy@|abuse@|postmaster@|webmaster@|aicommandhub\.site|dangreyt1234)/i;
const PREFERRED = /^(hello|hi|info|contact|enquiries|enquiry|studio|team|newbusiness|new\.business|business|sales|office|mail|work)@/i;

const rootDomain = (h: string) => h.replace(/^www\./i, '').toLowerCase();
const decode = (s: string) => s.replace(/&#64;|&#x40;|%40|\s*\[at\]\s*|\s*\(at\)\s*/gi, '@').replace(/&amp;/g, '&').replace(/&#46;|\s*\[dot\]\s*/gi, '.');

export async function fetchPage(raw: string, ms = 8000, cap = 400_000): Promise<{ url: string; html: string } | null> {
  let url = raw;
  for (let hop = 0; hop < 4; hop++) {
    try {
      await assertPublicUrl(url);
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, redirect: 'manual', signal: AbortSignal.timeout(ms), cache: 'no-store' });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location')!, url).toString(); continue; }
      if (!res.ok || !res.body) return null;
      const reader = res.body.getReader(); const dec = new TextDecoder(); let html = ''; let n = 0;
      while (true) { const { done, value } = await reader.read(); if (done) break; n += value.length; html += dec.decode(value, { stream: true }); if (n > cap) { reader.cancel().catch(() => {}); break; } }
      return { url, html };
    } catch { return null; }
  }
  return null;
}

// DuckDuckGo region per country (English-speaking where it exists, otherwise the local market).
const DDG_REGION: Record<string, string> = { GB: 'uk-en', IE: 'ie-en', US: 'us-en', CA: 'ca-en', AU: 'au-en', NZ: 'nz-en', ZA: 'za-en', SG: 'sg-en', IN: 'in-en', AE: 'xa-en', DE: 'de-de', AT: 'at-de', CH: 'ch-de', FR: 'fr-fr', BE: 'be-nl', NL: 'nl-nl', ES: 'es-es', PT: 'pt-pt', IT: 'it-it', SE: 'se-sv', DK: 'dk-da', NO: 'no-no', FI: 'fi-fi', PL: 'pl-pl', CZ: 'cz-cs', EE: 'ee-et', LT: 'lt-lt', GR: 'gr-el', MT: 'mt-en', LU: 'fr-fr', HU: 'hu-hu', RO: 'ro-ro', MX: 'mx-es', BR: 'br-pt' };

async function searchUrls(query: string, page = 1, cc = 'GB'): Promise<string[]> {
  const out: string[] = [];
  if (page > 1) return bingUrls(query, page, cc);
  const ddg = await fetchPage(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=${DDG_REGION[cc] ?? 'wt-wt'}`, 10000);
  if (ddg) for (const m of ddg.html.matchAll(/class="result__a"[^>]+href="([^"]+)"/g)) {
    let href = m[1].replace(/&amp;/g, '&');
    const u = href.match(/[?&]uddg=([^&]+)/)?.[1]; if (u) href = decodeURIComponent(u);
    if (href.startsWith('//')) href = 'https:' + href;
    if (/^https?:\/\//.test(href) && !/duckduckgo\.com\/y\.js/.test(href)) out.push(href);
  }
  if (out.length) return out;
  return bingUrls(query, 1, cc);
}

async function bingUrls(query: string, page: number, cc = 'GB'): Promise<string[]> {
  const out: string[] = [];
  const first = page > 1 ? `&first=${(page - 1) * 10 + 1}` : '';
  const bing = await fetchPage(`https://www.bing.com/search?q=${encodeURIComponent(query)}&cc=${cc}&setlang=en${first}`, 10000);
  if (bing) for (const m of bing.html.matchAll(/<h2[^>]*><a[^>]+href="([^"]+)"/g)) {
    let href = m[1].replace(/&amp;/g, '&');
    const enc = href.match(/[?&]u=a1([^&]+)/)?.[1];
    if (enc) { try { href = Buffer.from(enc.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch { continue; } }
    if (/^https?:\/\//.test(href)) out.push(href);
  }
  return out;
}

async function aiSuggestions(userId: string, audience: string, area: string, keywords: string): Promise<string[]> {
  try {
    const res = await callLLM({ userId, modelTier: 'STANDARD', stream: false, maxTokens: 1500, messages: [
      { role: 'system', content: 'Reply with a JSON array of website homepage URLs only, no code fences, no commentary.' },
      { role: 'user', content: `List 30 real, currently trading ${audience} in ${area} that could benefit from: ${keywords}. Give each business's own homepage URL (not directories or social media). Prefer small and medium independent firms. Only list businesses you are confident exist.` },
    ] });
    if (!res.ok) return [];
    const j: any = await res.json();
    const text: string = j?.choices?.[0]?.message?.content ?? '';
    return (text.match(/https?:\/\/[^\s"'\],]+/g) ?? []).slice(0, 40);
  } catch { return []; }
}

function emailsIn(html: string): string[] {
  const found = decode(html).match(/[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi) ?? [];
  return [...new Set(found.map(e => e.toLowerCase().replace(/^[._%+-]+/, '')))].filter(e => !BAD_EMAIL.test(e) && e.length < 80);
}
function companyName(html: string, host: string) {
  const og = html.match(/property=["']og:site_name["'][^>]*content=["']([^"']+)/i)?.[1];
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim();
  const generic = /^(home|homepage|home page|welcome|index|contact|contact us|about|about us)$/i;
  const parts = [og, ...(title?.split(/\s[|–—-]\s|\s·\s/) ?? [])].map(p => (p || '').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").trim());
  const pick = parts.find(p => p.length > 1 && !generic.test(p)) || '';
  return (pick && pick.length <= 60 ? pick : rootDomain(host).split('.')[0]).slice(0, 60);
}

async function emailForSite(home: string, relevance: RegExp, opts: { cc?: string; aiOnly?: boolean; freelance?: boolean } = {}): Promise<Prospect | null> {
  let base: URL; try { base = new URL(home); } catch { return null; }
  const page = await fetchPage(`${base.protocol}//${base.host}/`);
  if (!page) return null;
  const text = page.html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  if (!relevance.test(text)) return null;
  const aiInterest = AI_SIGNAL.test(text);
  if (opts.aiOnly && !aiInterest) return null;
  const host = new URL(page.url).host;
  let emails = emailsIn(page.html);
  if (!emails.length) {
    const links = [...page.html.matchAll(/href="([^"#]*(?:contact|get-in-touch|enquir|about)[^"#]*)"/gi)].map(m => { try { return new URL(m[1], page.url).toString(); } catch { return ''; } }).filter(u => u && new URL(u).host === host);
    const tries = [...new Set([...links, `${base.protocol}//${host}/contact`, `${base.protocol}//${host}/contact-us`])].slice(0, 3);
    for (const t of tries) { const p = await fetchPage(t, 7000); if (p) emails = emailsIn(p.html); if (emails.length) break; }
  }
  if (!emails.length) return null;
  const dom = rootDomain(host);
  const own = emails.filter(e => e.endsWith('@' + dom) || e.split('@')[1].endsWith('.' + dom) || dom.endsWith(e.split('@')[1]));
  // A personal webmail address only counts when it is the ONLY address on a small business's site (a sole trader's own inbox).
  // Freelancers often use their own webmail inbox, so for them it counts whatever the site's domain.
  const soleWebmail = emails.length === 1 && WEBMAIL.test(emails[0]);
  const pool = own.length ? own : soleWebmail && (opts.freelance || !/\.(com|org|net)$/.test(dom)) ? emails : [];
  if (!pool.length) return null;
  const email = pool.find(e => PREFERRED.test(e)) ?? pool[0];
  const tld = dom.match(/\.(uk|ie|au|nz|ca)$/)?.[1];
  const country = tld ? ({ uk: 'GB', ie: 'IE', au: 'AU', nz: 'NZ', ca: 'CA' } as Record<string, string>)[tld] : opts.cc;
  const kind: 'business' | 'freelancer' = WEBMAIL.test(email) || (opts.freelance && FREELANCE_SIGNAL.test(text)) ? 'freelancer' : 'business';
  const note = kind === 'freelancer' && country && CONSENT_COUNTRIES.has(country)
    ? 'Likely an individual / sole trader: in this country cold marketing email usually needs their consent first — invite them to opt in rather than pitching.'
    : undefined;
  return { email, company: companyName(page.html, host), url: `${base.protocol}//${host}/`, kind, country, aiInterest, note };
}

// Counties expand into their towns so every run can search somewhere new.
const TOWNS: Record<string, string[]> = {
  sussex: ['Brighton', 'Hove', 'Eastbourne', 'Hastings', 'Worthing', 'Crawley', 'Horsham', 'Lewes', 'Chichester', 'Haywards Heath', 'Bexhill', 'Uckfield', 'Burgess Hill', 'Bognor Regis'],
  kent: ['Maidstone', 'Canterbury', 'Tunbridge Wells', 'Ashford', 'Sevenoaks', 'Tonbridge', 'Folkestone', 'Margate', 'Dartford', 'Whitstable', 'Rochester'],
  surrey: ['Guildford', 'Woking', 'Epsom', 'Reigate', 'Farnham', 'Redhill', 'Camberley', 'Dorking', 'Kingston upon Thames', 'Weybridge'],
  london: ['Shoreditch', 'Islington', 'Camden', 'Clerkenwell', 'Hackney', 'Southwark', 'Soho', 'Brixton', 'Wimbledon', 'Croydon', 'Richmond', 'Greenwich', 'Hammersmith', 'Canary Wharf'],
};
// Cities around the world, each with its country code so the search engines look in the right market.
const CITIES: Record<string, [string, string][]> = {
  uk: [['London', 'GB'], ['Manchester', 'GB'], ['Birmingham', 'GB'], ['Leeds', 'GB'], ['Bristol', 'GB'], ['Glasgow', 'GB'], ['Edinburgh', 'GB'], ['Liverpool', 'GB'], ['Sheffield', 'GB'], ['Newcastle', 'GB'], ['Nottingham', 'GB'], ['Cardiff', 'GB'], ['Belfast', 'GB'], ['Leicester', 'GB'], ['Southampton', 'GB'], ['Oxford', 'GB'], ['Cambridge', 'GB'], ['Reading', 'GB'], ['Milton Keynes', 'GB'], ['Norwich', 'GB'], ['Exeter', 'GB'], ['York', 'GB'], ['Bath', 'GB'], ['Aberdeen', 'GB'], ['Swansea', 'GB'], ['Plymouth', 'GB'], ['Coventry', 'GB'], ['Derby', 'GB'], ['Bournemouth', 'GB'], ['Cheltenham', 'GB'], ['Brighton', 'GB'], ['Guildford', 'GB'], ['Maidstone', 'GB'], ['Canterbury', 'GB'], ['Eastbourne', 'GB']],
  ireland: [['Dublin', 'IE'], ['Cork', 'IE'], ['Galway', 'IE'], ['Limerick', 'IE']],
  europe: [['Amsterdam', 'NL'], ['Rotterdam', 'NL'], ['Utrecht', 'NL'], ['Berlin', 'DE'], ['Munich', 'DE'], ['Hamburg', 'DE'], ['Frankfurt', 'DE'], ['Cologne', 'DE'], ['Paris', 'FR'], ['Lyon', 'FR'], ['Bordeaux', 'FR'], ['Madrid', 'ES'], ['Barcelona', 'ES'], ['Valencia', 'ES'], ['Lisbon', 'PT'], ['Porto', 'PT'], ['Milan', 'IT'], ['Rome', 'IT'], ['Brussels', 'BE'], ['Antwerp', 'BE'], ['Copenhagen', 'DK'], ['Stockholm', 'SE'], ['Gothenburg', 'SE'], ['Oslo', 'NO'], ['Helsinki', 'FI'], ['Zurich', 'CH'], ['Geneva', 'CH'], ['Vienna', 'AT'], ['Warsaw', 'PL'], ['Krakow', 'PL'], ['Prague', 'CZ'], ['Tallinn', 'EE'], ['Vilnius', 'LT'], ['Athens', 'GR'], ['Valletta', 'MT'], ['Luxembourg', 'LU'], ['Budapest', 'HU'], ['Bucharest', 'RO'], ['Dublin', 'IE']],
  usa: [['New York', 'US'], ['Los Angeles', 'US'], ['Chicago', 'US'], ['Houston', 'US'], ['Austin', 'US'], ['Dallas', 'US'], ['San Francisco', 'US'], ['San Diego', 'US'], ['Seattle', 'US'], ['Portland', 'US'], ['Denver', 'US'], ['Phoenix', 'US'], ['Miami', 'US'], ['Orlando', 'US'], ['Tampa', 'US'], ['Atlanta', 'US'], ['Nashville', 'US'], ['Charlotte', 'US'], ['Raleigh', 'US'], ['Boston', 'US'], ['Philadelphia', 'US'], ['Pittsburgh', 'US'], ['Washington DC', 'US'], ['Baltimore', 'US'], ['Detroit', 'US'], ['Minneapolis', 'US'], ['Columbus', 'US'], ['Cleveland', 'US'], ['Indianapolis', 'US'], ['Kansas City', 'US'], ['St Louis', 'US'], ['Salt Lake City', 'US'], ['Las Vegas', 'US'], ['Sacramento', 'US'], ['San Jose', 'US'], ['New Orleans', 'US'], ['Richmond Virginia', 'US']],
  canada: [['Toronto', 'CA'], ['Vancouver', 'CA'], ['Montreal', 'CA'], ['Calgary', 'CA'], ['Ottawa', 'CA'], ['Edmonton', 'CA'], ['Winnipeg', 'CA'], ['Halifax', 'CA']],
  australia: [['Sydney', 'AU'], ['Melbourne', 'AU'], ['Brisbane', 'AU'], ['Perth', 'AU'], ['Adelaide', 'AU'], ['Gold Coast', 'AU'], ['Canberra', 'AU'], ['Newcastle NSW', 'AU'], ['Hobart', 'AU'], ['Sunshine Coast', 'AU'], ['Geelong', 'AU'], ['Darwin', 'AU']],
  newzealand: [['Auckland', 'NZ'], ['Wellington', 'NZ'], ['Christchurch', 'NZ'], ['Hamilton NZ', 'NZ'], ['Tauranga', 'NZ'], ['Dunedin', 'NZ'], ['Queenstown', 'NZ'], ['Nelson NZ', 'NZ']],
  other: [['Cape Town', 'ZA'], ['Johannesburg', 'ZA'], ['Singapore', 'SG'], ['Dubai', 'AE'], ['Bangalore', 'IN'], ['Mumbai', 'IN'], ['Mexico City', 'MX'], ['Sao Paulo', 'BR']],
};
const ENGLISH = ['uk', 'ireland', 'usa', 'canada', 'australia', 'newzealand'];
export const REGION_CHOICES = [
  { key: 'uk', label: 'United Kingdom' }, { key: 'ireland', label: 'Ireland' }, { key: 'usa', label: 'United States' }, { key: 'canada', label: 'Canada' },
  { key: 'australia', label: 'Australia' }, { key: 'newzealand', label: 'New Zealand' }, { key: 'europe', label: 'Europe (rest)' },
];
const REGION_ALIASES: Record<string, string[]> = {
  worldwide: Object.keys(CITIES), everywhere: Object.keys(CITIES), global: Object.keys(CITIES), international: Object.keys(CITIES), world: Object.keys(CITIES),
  uk: ['uk'], 'the uk': ['uk'], 'united kingdom': ['uk'], britain: ['uk'], 'great britain': ['uk'], england: ['uk'],
  ireland: ['ireland'], europe: ['europe', 'ireland'], eu: ['europe', 'ireland'],
  usa: ['usa'], us: ['usa'], 'the usa': ['usa'], 'the us': ['usa'], 'united states': ['usa'], america: ['usa', 'canada'], 'north america': ['usa', 'canada'],
  canada: ['canada'], australia: ['australia'], aus: ['australia'], 'new zealand': ['newzealand'], nz: ['newzealand'], newzealand: ['newzealand'], oceania: ['australia', 'newzealand'], anz: ['australia', 'newzealand'],
  'english-speaking': ENGLISH, 'english speaking': ENGLISH, english: ENGLISH, anglosphere: ENGLISH, 'english-speaking countries': ENGLISH, 'english speaking countries': ENGLISH,
};
const AGENCY_TYPES = ['design', 'marketing', 'digital', 'web design', 'branding', 'creative', 'SEO', 'social media', 'PR', 'advertising', 'video production', 'graphic design', 'content marketing', 'web development'];
// Other small businesses that juggle lots of routine admin and client work — likely to want AI Command Hub.
const BUSINESS_TYPES = ['recruitment agency', 'management consultancy', 'accountancy firm', 'bookkeeping firm', 'law firm', 'estate agency', 'property management company', 'IT services company', 'software startup', 'ecommerce brand', 'architecture firm', 'events company', 'travel agency', 'insurance broker', 'financial adviser', 'business coach', 'training company', 'translation agency', 'logistics company', 'cleaning company', 'dental practice', 'veterinary practice', 'fitness studio', 'photography studio', 'printing company'];
// Freelancers and sole traders who sell their own skills — prime users of cheap marketing automation.
const FREELANCER_TYPES = ['freelance graphic designer', 'freelance web designer', 'freelance copywriter', 'freelance photographer', 'freelance videographer', 'freelance web developer', 'freelance marketing consultant', 'freelance social media manager', 'virtual assistant', 'freelance bookkeeper', 'business coach', 'life coach', 'personal trainer', 'freelance illustrator', 'freelance SEO consultant', 'wedding photographer', 'freelance UX designer'];
// Businesses and people already showing an interest in AI and automation.
const AI_TYPES = ['AI consultant', 'AI automation agency', 'AI training company', 'ChatGPT consultant', 'no-code agency', 'Zapier consultant', 'marketing automation consultant', 'AI startup', 'SaaS startup', 'automation consultant', 'digital transformation consultancy', 'chatbot agency'];
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export async function findProspects(userId: string, opts: { keywords?: any; audience?: string; area?: string; limit?: number; exclude?: string; aiOnly?: boolean }) {
  const t0 = Date.now();
  const keywords = (Array.isArray(opts.keywords) ? opts.keywords.join(', ') : String(opts.keywords ?? '')).slice(0, 300) || 'business automation';
  const audience = (opts.audience || 'design, marketing and digital agencies').slice(0, 150);
  const area = (opts.area || 'the UK').slice(0, 100);
  const limit = Math.min(50, Math.max(1, Math.floor(Number(opts.limit) || 25)));
  // Never return anyone already emailed (any time) or unsubscribed, so every run finds NEW businesses.
  const [past, unsubs] = await Promise.all([
    prisma.outboundEmail.findMany({ where: { userId }, select: { to: true }, distinct: ['to'], take: 5000 }).catch(() => [] as { to: string }[]),
    prisma.subscriber.findMany({ where: { status: 'UNSUBSCRIBED' }, select: { email: true }, take: 5000 }).catch(() => [] as { email: string }[]),
  ]);
  const doneEmails = new Set([...past.map(p => p.to.toLowerCase()), ...unsubs.map(u => u.email.toLowerCase())]);
  const doneDomains = new Set([...doneEmails].map(e => e.split('@')[1]).filter(d => d && !/^(gmail|outlook|hotmail|btinternet|yahoo|icloud)\./.test(d)));
  const exclude = String(opts.exclude ?? '').toLowerCase();
  const words = audience.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 4 && !['their', 'local', 'small'].includes(w));
  const isAgency = /agenc/i.test(audience);
  const wideBiz = /business|compan|firm|startup|everyone|any/i.test(audience);
  const freelance = /freelanc|self-employed|sole trader|solopreneur|coach|independent/i.test(audience);
  const aiAudience = /\bAI\b|artificial|automation|chatgpt|no-code/i.test(audience);
  const rels: RegExp[] = [];
  if (wideBiz) rels.push(/\b(agenc(y|ies)|studio|consult|firm|clients?|services|company|ltd|limited|llc|inc|gmbh|team|practice|office)\b/i);
  else if (isAgency) rels.push(/\b(agenc(y|ies)|studio|consultancy)\b/i);
  if (freelance) rels.push(FREELANCE_SIGNAL, /\b(portfolio|my work|services|clients?|bookings?)\b/i);
  if (aiAudience) rels.push(AI_SIGNAL);
  if (!rels.length) rels.push(new RegExp(words.length ? words.map(w => w.replace(/s$/, '')).join('|') : '.', 'i'));
  const relevance = new RegExp(rels.map(r => r.source).join('|'), 'i');
  const parts = (s: string) => s.split(/,|\band\b|&/i).map(x => x.trim()).filter(Boolean);
  const given = parts(audience).map(t => t.replace(/\bagenc(y|ies)\b/i, '').trim()).filter(t => t && !/business|compan|firm|startup|everyone|any|^small$|^local$|freelanc|interest|people|^ai$/i.test(t)).map(t => (isAgency ? `${t} agency` : t));
  const types = [...new Set([...given, ...(isAgency ? AGENCY_TYPES.map(t => `${t} agency`) : []), ...(wideBiz ? BUSINESS_TYPES : []), ...(freelance ? FREELANCER_TYPES : []), ...(aiAudience ? AI_TYPES : [])])];
  if (!types.length) types.push(audience);
  // Places: worldwide / Europe / USA etc. expand into cities (each with its country), counties into towns.
  const places: [string, string][] = [];
  for (const p of parts(area)) {
    const key = p.toLowerCase();
    const regions = REGION_ALIASES[key] ?? (CITIES[key] ? [key] : null);
    if (regions) regions.forEach(r => places.push(...CITIES[r]));
    else if (TOWNS[key]) places.push([p, 'GB'], ...TOWNS[key].map(t => [t, 'GB'] as [string, string]));
    else places.push([p, /\b(uk|england|scotland|wales|sussex|kent|surrey|london)\b/i.test(p) ? 'GB' : 'US']);
  }
  const uniq = [...new Map(places.map(pl => [pl[0], pl])).values()];
  // Every type × place combination, shuffled, so each run searches different corners of the market.
  const combos = shuffle(types.flatMap(t => uniq.map(([city, cc]) => ({ q: `${t} ${city}`.replace(/\s+/g, ' ').trim(), cc }))));
  const seen = new Set<string>(); const candidates: string[] = []; const ccOf = new Map<string, string>();
  const addAll = (urls: string[], cc?: string) => {
    for (const u of urls) {
      try { const h = rootDomain(new URL(u).hostname); if (seen.has(h) || SKIP_HOSTS.test(h) || exclude.includes(h) || doneDomains.has(h)) continue; seen.add(h); candidates.push(u); if (cc) ccOf.set(u, cc); } catch { /* bad url */ }
    }
  };
  const sources = { search: 0, ai: 0, queries: 0 };
  const ai = aiSuggestions(userId, audience, area, keywords).then(l => { sources.ai = l.length; return l; });
  const found: Prospect[] = []; const emails = new Set<string>(); let checked = 0; let q = 0;
  const want = limit * 8;
  // Search in waves: a few queries (plus page 2), then check the new websites, until we have enough or run out of time.
  while (found.length < limit && Date.now() - t0 < 110_000) {
    if (candidates.length - checked < 10 && q < combos.length) {
      const wave = combos.slice(q, q + 4); q += wave.length; sources.queries += wave.length;
      const lists = await Promise.all(wave.flatMap(w => [searchUrls(w.q, 1, w.cc), searchUrls(w.q, 2, w.cc)]));
      sources.search += lists.reduce((n, l) => n + l.length, 0);
      lists.forEach((l, i) => addAll(l, wave[Math.floor(i / 2)].cc));
      if (q <= 4) addAll(await ai);
    }
    if (checked >= candidates.length) { if (q >= combos.length || candidates.length >= want * 3) break; continue; }
    const slice = candidates.slice(checked, checked + 10);
    const batch = await Promise.all(slice.map(u => emailForSite(u, relevance, { cc: ccOf.get(u), aiOnly: !!opts.aiOnly, freelance })));
    checked += slice.length;
    for (const p of batch) if (p && !emails.has(p.email) && !doneEmails.has(p.email) && !exclude.includes(p.email) && found.length < limit) { emails.add(p.email); found.push(p); }
  }
  const text = found.length
    ? `Found ${found.length} contact email${found.length === 1 ? '' : 's'} on ${checked} websites checked:\n${found.map(p => `- ${p.company} <${p.email}> (${p.url})${p.kind === 'freelancer' ? ' [freelancer]' : ''}${p.aiInterest ? ' [mentions AI]' : ''}${p.country ? ` [${p.country}]` : ''}`).join('\n')}`
    : `No contact emails found — checked ${checked} of ${candidates.length} websites (search results: ${sources.search}, AI suggestions: ${sources.ai}).`;
  return { list: found, checked, candidates: candidates.length, sources, text };
}
