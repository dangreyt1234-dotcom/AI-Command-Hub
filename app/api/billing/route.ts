export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { isConnectorOwner } from '@/lib/owner-connector';
import { getAccess } from '@/lib/access';
import { foundingStatus } from '@/lib/site-info';
import { ensurePrice, getStripe, getWebhookSecret, listPlans, saveWebhookSecret, slotFor, stripeErrorMessage, stripeMode } from '@/lib/billing';

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const owner = isConnectorOwner(userId);
  const site = owner ? await prisma.globalSettings.findUnique({ where: { id: 'global' } }) : null;
  const founding = await foundingStatus();
  const [access, me, plans, stripe] = await Promise.all([
    getAccess(userId),
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, subscriptionStatus: true, planPeriodEnd: true, lifetimeAccess: true, stripeCustomerId: true } }),
    listPlans(!owner),
    getStripe(),
  ]);
  return NextResponse.json({
    isOwner: owner,
    access,
    me: { plan: me?.plan ?? 'FREE', status: me?.subscriptionStatus ?? null, periodEnd: me?.planPeriodEnd ?? null, lifetime: !!me?.lifetimeAccess, hasCustomer: !!me?.stripeCustomerId },
    plans: owner ? plans : plans.filter(p => p.active && p.ready && !(p.key === 'LIFETIME' && founding.soldOut)),
    founding,
    site: site ? { foundingLimit: site.foundingLimit, supportEmail: site.supportEmail ?? '', businessDetails: site.businessDetails ?? '' } : undefined,
    stripe: owner ? { configured: !!stripe, mode: await stripeMode(), webhook: !!(await getWebhookSecret()) } : undefined,
  });
}

// Owner-only: save plan prices (the owner's own decision) and set up the webhook.
export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isConnectorOwner(userId)) return NextResponse.json({ error: 'Only the owner can change billing' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const stripe = await getStripe();

  try {
    if (body.action === 'savePlan') {
      const slot = slotFor(String(body.key));
      if (!slot) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 });
      const name = String(body.name ?? slot.defaultName).trim().slice(0, 40) || slot.defaultName;
      const description = String(body.description ?? '').trim().slice(0, 300);
      const pounds = body.amount === '' || body.amount == null ? null : Number(body.amount);
      if (pounds != null && (!Number.isFinite(pounds) || pounds < 0.3 || pounds > 100000)) {
        return NextResponse.json({ error: 'Enter a price between £0.30 and £100,000' }, { status: 400 });
      }
      const amountPence = pounds == null ? null : Math.round(pounds * 100);
      const interval = slot.recurring ? (body.interval === 'year' ? 'year' : 'month') : null;
      const active = !!body.active;
      if (active && amountPence == null) return NextResponse.json({ error: 'Set a price before switching the plan on' }, { status: 400 });
      const existing = await prisma.billingPlan.findUnique({ where: { key: slot.key } });
      let stripePriceId = existing?.stripePriceId ?? null;
      if (amountPence != null) {
        if (!stripe) return NextResponse.json({ error: 'Save your Stripe secret key in Tool Hub → Stripe first' }, { status: 400 });
        stripePriceId = await ensurePrice(stripe, slot.key, name, amountPence, interval, stripePriceId);
      }
      await prisma.billingPlan.upsert({
        where: { key: slot.key },
        update: { name, description, amountPence, interval, active, stripePriceId },
        create: { key: slot.key, name, description, amountPence, interval, active, stripePriceId },
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'saveTrial') {
      const days = Math.round(Number(body.days));
      if (!Number.isFinite(days) || days < 1 || days > 365) return NextResponse.json({ error: 'Enter a trial length between 1 and 365 days' }, { status: 400 });
      await prisma.globalSettings.upsert({ where: { id: 'global' }, create: { id: 'global', trialDays: days }, update: { trialDays: days } });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'saveSiteDetails') {
      const raw = body.foundingLimit;
      const limit = raw === '' || raw == null ? null : Math.round(Number(raw));
      if (limit != null && (!Number.isFinite(limit) || limit < 1 || limit > 100000)) return NextResponse.json({ error: 'Founding places must be a whole number from 1, or blank for no limit' }, { status: 400 });
      const email = String(body.supportEmail ?? '').trim().slice(0, 120);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid support email' }, { status: 400 });
      const details = String(body.businessDetails ?? '').trim().slice(0, 300);
      const data = { foundingLimit: limit, supportEmail: email || null, businessDetails: details || null };
      await prisma.globalSettings.upsert({ where: { id: 'global' }, create: { id: 'global', ...data }, update: data });
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'setupWebhook') {
      if (!stripe) return NextResponse.json({ error: 'Save your Stripe secret key in Tool Hub → Stripe first' }, { status: 400 });
      const origin = req.headers.get('origin') || new URL(req.url).origin;
      const url = `${origin}/api/webhooks/stripe`;
      const events = ['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_failed'] as const;
      const existing = await stripe.webhookEndpoints.list({ limit: 100 });
      for (const w of existing.data.filter(w => w.url === url)) await stripe.webhookEndpoints.del(w.id);
      const ep = await stripe.webhookEndpoints.create({ url, enabled_events: [...events], description: 'AI Command Hub billing' });
      if (ep.secret) await saveWebhookSecret(userId, ep.secret);
      return NextResponse.json({ ok: true, url });
    }

    if (body.action === 'saveWebhookSecret') {
      const s = String(body.secret ?? '').trim();
      if (!s.startsWith('whsec_')) return NextResponse.json({ error: 'That does not look like a webhook signing secret (it starts with whsec_)' }, { status: 400 });
      await saveWebhookSecret(userId, s);
      return NextResponse.json({ ok: true });
    }
  } catch (e: any) {
    console.error('Billing admin error:', e?.type ?? '', e?.message ?? e);
    return NextResponse.json({ error: stripeErrorMessage(e) }, { status: 400 });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
