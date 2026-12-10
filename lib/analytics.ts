import { prisma } from './db';

const ownerIds = () => (process.env.CONNECTOR_OWNER_USER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
// Test and smoke-test accounts are never counted as real signups.
const realUser = () => ({ id: { notIn: ownerIds() }, NOT: { email: { endsWith: '@example.com' } } });
const PAID = ['active', 'trialing', 'past_due'];

export type SiteStats = Awaited<ReturnType<typeof getSiteStats>>;

export async function getSiteStats(days = 30) {
  const d = Math.min(Math.max(Math.round(days) || 30, 1), 365);
  const since = new Date(Date.now() - d * 864e5);
  const now = new Date();
  const [views, visitors, subsNew, subsTotal, signups, usersTotal, trialsActive, trialsEnded, paid, lifetime, recentSignups, viewRows, signupRows] = await Promise.all([
    prisma.pageView.count({ where: { type: 'view', createdAt: { gte: since } } }),
    prisma.pageView.groupBy({ by: ['visitorId'], where: { type: 'view', createdAt: { gte: since } } }).then(r => r.length),
    prisma.subscriber.count({ where: { status: 'SUBSCRIBED', createdAt: { gte: since } } }),
    prisma.subscriber.count({ where: { status: 'SUBSCRIBED' } }),
    prisma.user.count({ where: { ...realUser(), createdAt: { gte: since } } }),
    prisma.user.count({ where: realUser() }),
    prisma.user.count({ where: { ...realUser(), lifetimeAccess: false, OR: [{ subscriptionStatus: null }, { subscriptionStatus: { notIn: PAID } }], trialEndsAt: { gt: now } } }),
    prisma.user.count({ where: { ...realUser(), lifetimeAccess: false, OR: [{ subscriptionStatus: null }, { subscriptionStatus: { notIn: PAID } }], trialEndsAt: { lte: now } } }),
    prisma.user.count({ where: { ...realUser(), lifetimeAccess: false, subscriptionStatus: { in: PAID } } }),
    prisma.user.count({ where: { ...realUser(), lifetimeAccess: true } }),
    prisma.user.findMany({ where: { ...realUser(), createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, take: 20, select: { email: true, name: true, createdAt: true, trialEndsAt: true, subscriptionStatus: true, lifetimeAccess: true } }),
    prisma.pageView.findMany({ where: { type: 'view', createdAt: { gte: since } }, select: { path: true, referrer: true, utmSource: true, device: true, visitorId: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20000 }),
    prisma.user.findMany({ where: { ...realUser(), createdAt: { gte: since } }, select: { createdAt: true } }),
  ]);
  const tally = (keys: (string | null | undefined)[]) => {
    const m = new Map<string, number>();
    keys.forEach(k => { const key = k || 'Direct / unknown'; m.set(key, (m.get(key) ?? 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, count]) => ({ label, count }));
  };
  const host = (r?: string | null) => { if (!r) return null; try { return new URL(r).hostname.replace(/^www\./, ''); } catch { return null; } };
  const dayKey = (t: Date) => t.toISOString().slice(0, 10);
  const daily = new Map<string, { views: number; visitors: Set<string>; signups: number }>();
  for (let i = d - 1; i >= 0; i--) daily.set(dayKey(new Date(Date.now() - i * 864e5)), { views: 0, visitors: new Set(), signups: 0 });
  viewRows.forEach(v => { const x = daily.get(dayKey(v.createdAt)); if (x) { x.views++; x.visitors.add(v.visitorId); } });
  signupRows.forEach(u => { const x = daily.get(dayKey(u.createdAt)); if (x) x.signups++; });
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
  return {
    days: d,
    visitors, views, signups, subsNew, subsTotal, usersTotal, trialsActive, trialsEnded, paid, lifetime,
    visitorToSignup: pct(signups, visitors),
    visitorToSubscriber: pct(subsNew, visitors),
    signupToPaid: pct(paid + lifetime, usersTotal),
    topPages: tally(viewRows.map(v => v.path)),
    topSources: tally(viewRows.map(v => v.utmSource || host(v.referrer))),
    devices: tally(viewRows.map(v => v.device)),
    daily: [...daily.entries()].map(([date, x]) => ({ date, views: x.views, visitors: x.visitors.size, signups: x.signups })),
    recentSignups: recentSignups.map(u => ({ ...u, state: u.lifetimeAccess ? 'lifetime' : PAID.includes(u.subscriptionStatus ?? '') ? 'paid' : u.trialEndsAt && u.trialEndsAt > now ? 'trial' : 'trial ended' })),
  };
}

/** Plain-text summary for agents and the Overseer. Counts only — no visitor or customer emails. */
export function formatSiteStats(s: SiteStats) {
  const p = (v: number | null) => (v === null ? 'n/a' : `${v}%`);
  return `AICOMMANDHUB.SITE — last ${s.days} days (first-party analytics, real data)
Unique visitors: ${s.visitors} · page views: ${s.views}
New signups (free trial): ${s.signups} · visitor→signup ${p(s.visitorToSignup)}
New mailing-list subscribers: ${s.subsNew} (total on list ${s.subsTotal}) · visitor→subscriber ${p(s.visitorToSubscriber)}
All accounts: ${s.usersTotal} · trials active ${s.trialsActive} · trials ended unpaid ${s.trialsEnded} · paying subscribers ${s.paid} · lifetime members ${s.lifetime} · signup→paid ${p(s.signupToPaid)}
Top pages: ${s.topPages.map(x => `${x.label} (${x.count})`).join(', ') || 'none yet'}
Top sources: ${s.topSources.map(x => `${x.label} (${x.count})`).join(', ') || 'none yet'}
Devices: ${s.devices.map(x => `${x.label} (${x.count})`).join(', ') || 'none yet'}
(Test accounts and the owner are excluded. Visits by signed-in users are not counted.)`;
}
