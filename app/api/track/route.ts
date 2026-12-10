export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { auth } from '@/auth';

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python|axios|node-fetch|playwright|puppeteer/i;
const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);

/** Public, privacy-friendly page-view beacon. No IP address or cookies are stored. */
export async function POST(req: Request) {
  try {
    if (BOT.test(req.headers.get('user-agent') ?? '')) return new NextResponse(null, { status: 204 });
    const session = await auth().catch(() => null);
    if (session?.user) return new NextResponse(null, { status: 204 }); // signed-in users are customers/owner, not visitors
    const b = await req.json().catch(() => ({}));
    const path = str(b.path, 200);
    const visitorId = str(b.visitorId, 64);
    if (!path || !path.startsWith('/') || !visitorId || path.startsWith('/dashboard') || path.startsWith('/api')) return new NextResponse(null, { status: 204 });
    let referrer = str(b.referrer, 300);
    try { if (referrer && new URL(referrer).host === new URL(req.url).host) referrer = null; } catch { referrer = null; }
    await prisma.pageView.create({
      data: {
        type: 'view', path, visitorId, referrer,
        utmSource: str(b.utmSource, 80), utmMedium: str(b.utmMedium, 80), utmCampaign: str(b.utmCampaign, 120),
        device: ['mobile', 'tablet', 'desktop'].includes(b.device) ? b.device : null,
      },
    });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.error('track error', e);
    return new NextResponse(null, { status: 204 });
  }
}
