export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { isConnectorOwner } from '@/lib/owner-connector';

const money = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
};

async function snapshot(userId: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [settings, agents, loops, day, month] = await Promise.all([
    prisma.globalSettings.findUnique({ where: { id: 'global' } }),
    prisma.agent.findMany({ where: { userId }, orderBy: [{ isOverseer: 'desc' }, { name: 'asc' }], select: { id: true, name: true, avatar: true, isOverseer: true, budgetCap: true, budgetUsed: true } }),
    prisma.loop.findMany({ where: { userId }, orderBy: { name: 'asc' }, select: { id: true, name: true, budgetCap: true, budgetUsed: true } }),
    prisma.usageRecord.aggregate({ where: { userId, createdAt: { gte: today } }, _sum: { costEstimate: true } }),
    prisma.usageRecord.aggregate({ where: { userId, createdAt: { gte: monthStart } }, _sum: { costEstimate: true } }),
  ]);
  return {
    isOwner: isConnectorOwner(userId),
    dailyCap: settings?.dailyBudgetCap ?? 10,
    monthlyCap: settings?.monthlyBudgetCap ?? 100,
    spentToday: day._sum?.costEstimate ?? 0,
    spentMonth: month._sum?.costEstimate ?? 0,
    agents, loops,
  };
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(await snapshot(userId));
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { action, id } = body as { action?: string; id?: string };

  switch (action) {
    case 'setGlobal': {
      if (!isConnectorOwner(userId)) return NextResponse.json({ error: 'Only the owner can change the daily and monthly caps' }, { status: 403 });
      const daily = money(body.dailyCap), monthly = money(body.monthlyCap);
      if (daily === null || monthly === null) return NextResponse.json({ error: 'Enter amounts between £0 and £100,000' }, { status: 400 });
      await prisma.globalSettings.upsert({ where: { id: 'global' }, create: { id: 'global', dailyBudgetCap: daily, monthlyBudgetCap: monthly }, update: { dailyBudgetCap: daily, monthlyBudgetCap: monthly } });
      break;
    }
    case 'setAgentCap': {
      const cap = money(body.cap);
      if (cap === null || !id) return NextResponse.json({ error: 'Enter an amount between £0 and £100,000' }, { status: 400 });
      await prisma.agent.updateMany({ where: { id, userId }, data: { budgetCap: cap } });
      break;
    }
    case 'setAllAgentCaps': {
      const cap = money(body.cap);
      if (cap === null) return NextResponse.json({ error: 'Enter an amount between £0 and £100,000' }, { status: 400 });
      await prisma.agent.updateMany({ where: { userId }, data: { budgetCap: cap } });
      break;
    }
    case 'resetAgent':
      if (!id) return NextResponse.json({ error: 'Missing agent' }, { status: 400 });
      await prisma.agent.updateMany({ where: { id, userId }, data: { budgetUsed: 0 } });
      break;
    case 'resetAllAgents':
      await prisma.agent.updateMany({ where: { userId }, data: { budgetUsed: 0 } });
      break;
    case 'setLoopCap': {
      const cap = money(body.cap);
      if (cap === null || !id) return NextResponse.json({ error: 'Enter an amount between £0 and £100,000' }, { status: 400 });
      await prisma.loop.updateMany({ where: { id, userId }, data: { budgetCap: cap } });
      break;
    }
    case 'resetLoop':
      if (!id) return NextResponse.json({ error: 'Missing loop' }, { status: 400 });
      await prisma.loop.updateMany({ where: { id, userId }, data: { budgetUsed: 0 } });
      break;
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  return NextResponse.json(await snapshot(userId));
}
