export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { getStripe, stripeErrorMessage } from '@/lib/billing';

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { stripeCustomerId: true } });
  if (!user?.stripeCustomerId) return NextResponse.json({ error: 'No billing account yet' }, { status: 400 });
  const stripe = await getStripe();
  if (!stripe) return NextResponse.json({ error: 'Payments are not set up yet' }, { status: 503 });
  try {
    const origin = req.headers.get('origin') || new URL(req.url).origin;
    const ps = await stripe.billingPortal.sessions.create({ customer: user.stripeCustomerId, return_url: `${origin}/dashboard/billing` });
    return NextResponse.json({ url: ps.url });
  } catch (e: any) {
    console.error('Portal error:', e?.type ?? '', e?.message ?? e);
    return NextResponse.json({ error: stripeErrorMessage(e) }, { status: 400 });
  }
}
