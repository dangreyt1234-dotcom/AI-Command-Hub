export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const loops = await prisma.loop.findMany({
    where: { userId: session.user.id },
    include: { agents: { include: { agent: true } }, runs: { orderBy: { createdAt: 'desc' }, take: 5 } },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(loops);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { name, objective, targetDesc, maxIterations, stopCondition, frequency, agentIds, budgetCap } = await req.json();
  const loop = await prisma.loop.create({
    data: {
      userId: session.user.id, name, objective, targetDesc, maxIterations: maxIterations || 5,
      stopCondition, frequency: frequency || 'MANUAL', budgetCap: budgetCap || 2.0,
      agents: agentIds?.length ? { create: agentIds.map((aid: string, i: number) => ({ agentId: aid, order: i })) } : undefined,
    },
    include: { agents: { include: { agent: true } } },
  });
  await prisma.activityLog.create({ data: { userId: session.user.id, loopId: loop.id, action: 'loop_created', details: `Loop "${name}" created` } });
  return NextResponse.json(loop);
}
