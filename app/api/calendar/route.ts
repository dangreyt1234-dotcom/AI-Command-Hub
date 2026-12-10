export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { continueWork, resumeBudgetPaused } from '@/lib/workspace';
import { runDueAutomations } from '@/lib/automations';
import { createCalendarItem, dateToDay, dayToDate, londonDay, releaseDueItems, releaseItem } from '@/lib/calendar';

const STATUSES = ['SCHEDULED', 'DONE', 'SKIPPED'];
const PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];

async function release(userId: string) {
  const released = await releaseDueItems(userId).catch(e => { console.error('calendar release failed', e); return [] as string[]; });
  const resumed = await resumeBudgetPaused(userId).catch(e => { console.error('resume paused tasks failed', e); return [] as string[]; });
  // Scheduled automations ride on the same tick (dashboard load + hourly); run in the background so the page stays fast.
  runDueAutomations(userId).catch(e => console.error('scheduled automations failed', e));
  if (released.length) continueWork(userId, `with ${released.length} calendar item(s) due today`);
  else if (resumed.length) continueWork(userId, `now budget is available for ${resumed.length} paused task(s)`);
  return released;
}

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  const url = new URL(req.url);
  const released = await release(userId);
  if (url.searchParams.get('tick')) return NextResponse.json({ released: released.length });
  const today = londonDay();
  const from = dayToDate(url.searchParams.get('from')) ?? dayToDate(`${today.slice(0, 7)}-01`)!;
  const to = dayToDate(url.searchParams.get('to')) ?? new Date(from.getTime() + 42 * 86400000);
  const [items, overdue, agents] = await Promise.all([
    prisma.calendarItem.findMany({ where: { userId, date: { gte: from, lte: to } }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }], take: 500 }),
    prisma.calendarItem.findMany({ where: { userId, kind: 'USER_ACTION', status: 'SCHEDULED', date: { lt: dayToDate(today)! } }, orderBy: { date: 'asc' }, take: 50 }),
    prisma.agent.findMany({ where: { userId, isOverseer: false }, orderBy: { name: 'asc' }, select: { id: true, name: true, avatar: true } }),
  ]);
  const map = (i: typeof items[number]) => ({ ...i, day: dateToDay(i.date) });
  return NextResponse.json({ today, items: items.map(map), overdue: overdue.map(map), agents, released });
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    if (body.action === 'create') {
      const item = await createCalendarItem(userId, body, 'user');
      if (item.kind === 'AGENT_TASK' && item.date <= dayToDate(londonDay())!) await release(userId);
      return NextResponse.json({ ok: true, id: item.id });
    }
    const item = await prisma.calendarItem.findFirst({ where: { id: String(body.id ?? ''), userId } });
    if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    if (body.action === 'update') {
      const date = body.date !== undefined ? dayToDate(body.date) : undefined;
      if (date === null) return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
      await prisma.calendarItem.update({
        where: { id: item.id },
        data: {
          ...(date ? { date } : {}),
          ...(STATUSES.includes(body.status) ? { status: body.status } : {}),
          ...(PRIORITIES.includes(body.priority) ? { priority: body.priority } : {}),
          ...(body.title ? { title: String(body.title).slice(0, 200) } : {}),
        },
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'delete') {
      await prisma.calendarItem.delete({ where: { id: item.id } });
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'runNow') {
      const title = await releaseItem(userId, item.id);
      if (!title) return NextResponse.json({ error: 'Only scheduled agent items can be run' }, { status: 400 });
      continueWork(userId, `with calendar item "${title.slice(0, 80)}"`);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    console.error('calendar POST failed', e);
    return NextResponse.json({ error: e?.message ?? 'Could not save' }, { status: 400 });
  }
}
