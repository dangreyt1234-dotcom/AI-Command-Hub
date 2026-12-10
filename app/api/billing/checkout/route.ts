export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { getStripe, slotFor, stripeErrorMessage } from '@/lib/billing';
import { foundingStatus } from '@/lib/site-info';

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
  const { planKey } = await req.json().catch(() => ({}));
  const slot = slotFor(String(planKey));
  if (!slot) return NextResponse.json({ error: 'Unknown plan' }, { status: 400 });
  const plan = await prisma.billingPlan.findUnique({ where: { key: slot.key } });
  if (!plan?.active || !plan.stripePriceId) return NextResponse.json({ error: 'This plan is not available yet' }, { status: 400 });
  if (slot.key === 'LIFETIME') {
    const f = await foundingStatus();
    if (f.soldOut) return NextResponse.json({ error: 'All founding-member places have been taken' }, { status: 400 });
  }
  const stripe = await getStripe();
  if (!stripe) return NextResponse.json({ error: 'Payments are not set up yet' }, { status: 503 });

  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    let customer = user.stripeCustomerId;
    if (!customer) {
      const c = await stripe.customers.create({ email: user.email, name: user.name ?? undefined, metadata: { userId } });
      customer = c.id;
      await prisma.user.update({ where: { id: userId }, data: { stripeCustomerId: customer } });
    }
    const origin = req.headers.get('origin') || new URL(req.url).origin;
    const metadata = { app: 'ai-command-hub', userId, planKey: slot.key };
    const cs = await stripe.checkout.sessions.create({
      mode: slot.recurring ? 'subscription' : 'payment',
      customer,
      client_reference_id: userId,
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      metadata,
      ...(slot.recurring ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
      success_url: `${origin}/dashboard/billing?status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/billing?status=cancelled`,
    });
    return NextResponse.json({ url: cs.url });
  } catch (e: any) {
    console.error('Checkout error:', e?.type ?? '', e?.message ?? e);
    return NextResponse.json({ error: stripeErrorMessage(e) }, { status: 400 });
  }
}
