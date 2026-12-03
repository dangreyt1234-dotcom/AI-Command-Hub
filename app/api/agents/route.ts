export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const agents = await prisma.agent.findMany({ where: { userId: session.user.id }, orderBy: [{ isOverseer: 'desc' }, { name: 'asc' }] });
  return NextResponse.json(agents);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json();
  const agent = await prisma.agent.create({ data: { ...body, userId: session.user.id, isCustom: true } });
  return NextResponse.json(agent);
}
