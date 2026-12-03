export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const url = new URL(req.url);
  const q = url.searchParams.get('q') ?? '';
  const where: any = { userId: session.user.id };
  if (q) where.OR = [{ content: { contains: q, mode: 'insensitive' } }, { tags: { has: q } }];
  const memories = await prisma.memory.findMany({ where, orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }], take: 50 });
  return NextResponse.json(memories);
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(req.url).searchParams.get('id') ?? '';
  await prisma.memory.deleteMany({ where: { id, userId: session.user.id } });
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { content, tags, isPinned } = await req.json();
  const memory = await prisma.memory.create({ data: { userId: session.user.id, content, tags: tags || [], isPinned: isPinned || false } });
  return NextResponse.json(memory);
}
