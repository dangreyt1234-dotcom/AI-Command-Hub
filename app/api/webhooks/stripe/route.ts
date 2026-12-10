export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { prisma } from '@/lib/db';
import { getStripe, getWebhookSecret, periodEnd, slotFor } from '@/lib/billing';
import { heycatch } from '@/lib/heycatch-server';

const ACTIVE = new Set(['active', 'trialing', 'past_due']);

async function userFor(customer: string | null, userId?: string | null) {
  if (userId) {
    const u = await prisma.user.findUnique({ where: { id: userId } });
    if (u) return u;
  }
  if (customer) return prisma.user.findFirst({ where: { stripeCustomerId: customer } });
  return null;
}

async function applySubscription(sub: Stripe.Subscription, userIdHint?: string | null) {
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const user = await userFor(customer, userIdHint ?? sub.metadata?.userId);
  if (!user) return;
  const slot = slotFor(sub.metadata?.planKey ?? '');
  const live = ACTIVE.has(sub.status);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      stripeCustomerId: customer,
      stripeSubscriptionId: sub.id,
      subscriptionStatus: sub.status,
      planPeriodEnd: periodEnd(sub),
      plan: live ? ((slot?.tier ?? 'PRO') as any) : (user.lifetimeAccess ? 'PRO' : 'FREE'),
    },
  });
}

export async function POST(req: Request) {
  const stripe = await getStripe();
  if (!stripe) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const raw = await req.text();
  const secret = await getWebhookSecret();
  let event: Stripe.Event;
  try {
    if (secret) {
      const sig = req.headers.get('stripe-signature');
      if (!sig) return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
      event = stripe.webhooks.constructEvent(raw, sig, secret);
    } else {
      // No signing secret saved yet: trust only the copy of the event fetched straight from Stripe.
      const id = JSON.parse(raw)?.id;
      if (typeof id !== 'string' || !id.startsWith('evt_')) return NextResponse.json({ error: 'Bad event' }, { status: 400 });
      event = await stripe.events.retrieve(id);
    }
  } catch (e: any) {
    console.error('Stripe webhook verification failed:', e?.message);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const seen = await prisma.stripeEvent.findUnique({ where: { id: event.id } });
  if (seen) return NextResponse.json({ received: true, duplicate: true });

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.metadata?.app !== 'ai-command-hub' || !slotFor(s.metadata?.planKey ?? '')) break; // other apps share this Stripe account
        const userId = s.client_reference_id ?? s.metadata?.userId;
        const customer = typeof s.customer === 'string' ? s.customer : s.customer?.id ?? null;
        if (!userId) break;
        await heycatch.trackEvent(s.mode === 'subscription' ? 'subscription_started' : 'lifetime_purchased', { plan: s.metadata?.planKey ?? null, amount_pence: s.amount_total ?? null, currency: s.currency ?? null }, { userId });
        if (s.mode === 'subscription' && s.subscription) {
          const sub = await stripe.subscriptions.retrieve(typeof s.subscription === 'string' ? s.subscription : s.subscription.id);
          await applySubscription(sub, userId);
        } else if (s.mode === 'payment' && s.payment_status === 'paid') {
          const slot = slotFor(s.metadata?.planKey ?? '');
          const user = await userFor(customer, userId);
          if (user) {
            await prisma.user.update({
              where: { id: user.id },
              data: { lifetimeAccess: true, plan: user.plan === 'TEAM' ? 'TEAM' : ((slot?.tier ?? 'PRO') as any), ...(customer ? { stripeCustomerId: customer } : {}) },
            });
          }
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const known = await prisma.user.findFirst({ where: { OR: [{ stripeSubscriptionId: sub.id }, { stripeCustomerId: typeof sub.customer === 'string' ? sub.customer : sub.customer.id }] } });
        if (known || sub.metadata?.app === 'ai-command-hub') await applySubscription(sub);
        break;
      }
      case 'invoice.payment_failed': {
        const inv = event.data.object as Stripe.Invoice;
        const customer = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
        if (customer) await prisma.user.updateMany({ where: { stripeCustomerId: customer }, data: { subscriptionStatus: 'past_due' } });
        break;
      }
    }
    await prisma.stripeEvent.create({ data: { id: event.id, type: event.type } }).catch(() => undefined);
  } catch (e: any) {
    console.error('Stripe webhook handling error:', event.type, e?.message);
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
