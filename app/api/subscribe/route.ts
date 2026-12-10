export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

const EMAIL_RE = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,}$/i;

/** Public mailing-list sign-up. Always answers the same way so it never reveals who is on the list. */
export async function POST(req: Request) {
  try {
    const b = await req.json().catch(() => ({}));
    if (b.company) return NextResponse.json({ ok: true }); // honeypot
    const email = String(b.email ?? '').trim().toLowerCase().slice(0, 200);
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim().slice(0, 100) : null;
    const source = typeof b.source === 'string' ? b.source.slice(0, 60) : 'site';
    await prisma.subscriber.upsert({
      where: { email },
      create: { email, name, source },
      update: { status: 'SUBSCRIBED', ...(name ? { name } : {}) },
    });
    const vid = typeof b.visitorId === 'string' ? b.visitorId.slice(0, 64) : null;
    if (vid) await prisma.pageView.create({ data: { type: 'subscribe', path: source, visitorId: vid } }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('subscribe error', e);
    return NextResponse.json({ error: 'Something went wrong — please try again.' }, { status: 500 });
  }
}
