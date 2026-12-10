export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { isConnectorOwner } from '@/lib/owner-connector';

const KINDS = ['SUGGESTION', 'BUG', 'FIX', 'OTHER'];
const STATUSES = ['NEW', 'REVIEWED', 'DONE'];
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter(t => now - t < 10 * 60 * 1000);
  if (list.length >= 5) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  return false;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body.website) return NextResponse.json({ ok: true }); // honeypot
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (limited(ip)) return NextResponse.json({ error: 'Too many messages — please try again in a few minutes.' }, { status: 429 });
  const message = String(body.message ?? '').trim();
  if (message.length < 5 || message.length > 3000) return NextResponse.json({ error: 'Please write between 5 and 3,000 characters.' }, { status: 400 });
  const email = String(body.email ?? '').trim().slice(0, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'That email address does not look right.' }, { status: 400 });
  const kind = KINDS.includes(body.kind) ? body.kind : 'OTHER';
  const session = await auth().catch(() => null);
  await prisma.feedback.create({
    data: {
      userId: session?.user?.id ?? null,
      name: String(body.name ?? '').trim().slice(0, 100) || session?.user?.name || null,
      email: email || session?.user?.email || null,
      kind,
      message,
      page: String(body.page ?? '').slice(0, 300) || null,
    },
  });
  return NextResponse.json({ ok: true });
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const owner = isConnectorOwner(userId);
  const items = await prisma.feedback.findMany({ where: owner ? {} : { userId }, orderBy: { createdAt: 'desc' }, take: 300 });
  return NextResponse.json({ items, owner });
}

export async function PATCH(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isConnectorOwner(userId)) return NextResponse.json({ error: 'Only the site owner can update feedback' }, { status: 403 });
  const { id, status } = await req.json().catch(() => ({}));
  if (!id || !STATUSES.includes(status)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  await prisma.feedback.update({ where: { id }, data: { status } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isConnectorOwner(userId)) return NextResponse.json({ error: 'Only the site owner can delete feedback' }, { status: 403 });
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  await prisma.feedback.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
