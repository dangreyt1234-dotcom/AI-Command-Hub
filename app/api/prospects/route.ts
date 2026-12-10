export const dynamic = 'force-dynamic';
export const maxDuration = 130;
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { findProspects } from '@/lib/prospect-finder';

const running = new Set<string>();
const REGIONS = ['uk', 'ireland', 'usa', 'canada', 'australia', 'newzealand', 'europe'];
const AUDIENCES: Record<string, string> = { business: 'small businesses', freelancer: 'freelancers', ai: 'people interested in AI and automation' };

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  if (running.has(userId)) return NextResponse.json({ error: 'A search is already running — wait for it to finish.' }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const regions = (Array.isArray(b.regions) ? b.regions : []).filter((r: string) => REGIONS.includes(r));
  const audiences = (Array.isArray(b.audiences) ? b.audiences : []).map((a: string) => AUDIENCES[a]).filter(Boolean);
  if (!regions.length) return NextResponse.json({ error: 'Pick at least one country' }, { status: 400 });
  if (!audiences.length) return NextResponse.json({ error: 'Pick at least one type of contact' }, { status: 400 });
  const extra = String(b.extra ?? '').slice(0, 100).trim();
  running.add(userId);
  try {
    const r = await findProspects(userId, {
      area: regions.join(', '),
      audience: [extra, ...audiences].filter(Boolean).join(', '),
      keywords: String(b.keywords ?? '').slice(0, 200) || 'AI automation, marketing automation, saving time',
      limit: Math.min(50, Math.max(5, Number(b.limit) || 25)),
      aiOnly: !!b.aiOnly,
    });
    return NextResponse.json({ list: r.list, checked: r.checked, candidates: r.candidates });
  } catch (e: any) {
    console.error('prospect search failed', e);
    return NextResponse.json({ error: 'Search failed — please try again in a minute.' }, { status: 500 });
  } finally { running.delete(userId); }
}
