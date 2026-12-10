import { prisma } from '@/lib/db';
import type { TaskPriority } from '@prisma/client';

const PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];

/** Today's date in London as YYYY-MM-DD. */
export function londonDay(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Parse YYYY-MM-DD into the stored UTC-midnight Date, or null if invalid. */
export function dayToDate(day: unknown): Date | null {
  const s = String(day ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const dateToDay = (d: Date) => d.toISOString().slice(0, 10);

export async function createCalendarItem(userId: string, input: any, createdBy = 'user') {
  const date = dayToDate(input.date);
  const title = String(input.title ?? '').trim().slice(0, 200);
  if (!date || !title) throw new Error('A title and a valid date (YYYY-MM-DD) are needed');
  const kind = input.kind === 'AGENT_TASK' ? 'AGENT_TASK' : 'USER_ACTION';
  let agent: { id: string; name: string } | null = null;
  if (kind === 'AGENT_TASK') {
    agent = await prisma.agent.findFirst({
      where: { userId, isOverseer: false, ...(input.agentId ? { id: String(input.agentId) } : { name: String(input.agentName ?? '') }) },
      select: { id: true, name: true },
    });
  }
  return prisma.calendarItem.create({
    data: {
      userId, title, date, kind, createdBy,
      description: input.description ? String(input.description).slice(0, 5000) : null,
      priority: PRIORITIES.includes(input.priority) ? input.priority : 'MEDIUM',
      agentId: agent?.id ?? null,
      agentName: agent?.name ?? (kind === 'AGENT_TASK' && input.agentName ? String(input.agentName).slice(0, 100) : null),
    },
  });
}

/** Turns one scheduled agent item into a QUEUED task the carry-on engine will run. */
export async function releaseItem(userId: string, id: string): Promise<string | null> {
  const item = await prisma.calendarItem.findFirst({ where: { id, userId, kind: 'AGENT_TASK', status: 'SCHEDULED' } });
  if (!item) return null;
  const agent = item.agentId
    ? await prisma.agent.findFirst({ where: { id: item.agentId, userId } })
    : item.agentName ? await prisma.agent.findFirst({ where: { userId, name: item.agentName, isOverseer: false } }) : null;
  const task = await prisma.task.create({
    data: {
      userId, title: item.title, priority: (PRIORITIES.includes(item.priority) ? item.priority : 'MEDIUM') as TaskPriority,
      description: `${item.description || item.title}\n\n(Scheduled on the calendar for ${dateToDay(item.date)}.)`,
      ...(agent ? { agents: { create: { agentId: agent.id, role: 'lead' } } } : {}),
    },
  });
  await prisma.calendarItem.update({ where: { id: item.id }, data: { status: 'RELEASED', taskId: task.id } });
  return task.title;
}

/** Releases every agent item scheduled for today or earlier. Returns the titles released. */
export async function releaseDueItems(userId: string): Promise<string[]> {
  const today = dayToDate(londonDay())!;
  const due = await prisma.calendarItem.findMany({ where: { userId, kind: 'AGENT_TASK', status: 'SCHEDULED', date: { lte: today } }, orderBy: { date: 'asc' }, take: 20 });
  const out: string[] = [];
  for (const d of due) {
    try { const t = await releaseItem(userId, d.id); if (t) out.push(t); } catch (e) { console.error('calendar release failed', e); }
  }
  return out;
}

/** Text summary for the Overseer snapshot. */
export async function calendarSnapshot(userId: string): Promise<string> {
  const today = dayToDate(londonDay())!;
  const end = new Date(today.getTime() + 14 * 86400000);
  const [upcoming, overdue] = await Promise.all([
    prisma.calendarItem.findMany({ where: { userId, date: { gte: today, lte: end } }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }], take: 60 }),
    prisma.calendarItem.findMany({ where: { userId, kind: 'USER_ACTION', status: 'SCHEDULED', date: { lt: today } }, orderBy: { date: 'asc' }, take: 20 }),
  ]);
  const line = (i: typeof upcoming[number]) => `- ${dateToDay(i.date)} | ${i.kind === 'AGENT_TASK' ? `agent: ${i.agentName ?? 'unassigned'}` : 'for the owner'} | "${i.title}" | ${i.status}${i.taskId ? ` | taskId=${i.taskId}` : ''}`;
  return `CALENDAR (today ${dateToDay(today)}; next 14 days, ${upcoming.length} item(s)):\n${upcoming.map(line).join('\n') || '- nothing scheduled'}${overdue.length ? `\nOVERDUE OWNER ACTIONS (${overdue.length}):\n${overdue.map(line).join('\n')}` : ''}`;
}
