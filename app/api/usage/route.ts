export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const today = new Date(); today.setHours(0,0,0,0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [daily, monthly, byAgent, settings] = await Promise.all([
    prisma.usageRecord.aggregate({ where: { userId: session.user.id, createdAt: { gte: today } }, _sum: { costEstimate: true, tokensIn: true, tokensOut: true }, _count: true }),
    prisma.usageRecord.aggregate({ where: { userId: session.user.id, createdAt: { gte: monthStart } }, _sum: { costEstimate: true, tokensIn: true, tokensOut: true }, _count: true }),
    prisma.usageRecord.groupBy({ by: ['agentId'], where: { userId: session.user.id, createdAt: { gte: monthStart } }, _sum: { costEstimate: true }, _count: true }),
    prisma.globalSettings.findUnique({ where: { id: 'global' } }),
  ]);
  return NextResponse.json({ daily, monthly, byAgent, settings });
}
