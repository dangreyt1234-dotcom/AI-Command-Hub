export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const settings = await prisma.globalSettings.findUnique({ where: { id: 'global' } });
  return NextResponse.json(settings ?? { dailyBudgetCap: 10, monthlyBudgetCap: 100, approvalThreshold: 1, autoPause: true });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json();
  const settings = await prisma.globalSettings.upsert({ where: { id: 'global' }, create: { id: 'global', ...body }, update: body });
  return NextResponse.json(settings);
}
