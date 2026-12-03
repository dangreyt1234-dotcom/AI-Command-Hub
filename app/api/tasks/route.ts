export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const tasks = await prisma.task.findMany({
    where: { userId: session.user.id, parentId: null },
    include: { agents: { include: { agent: true } }, subtasks: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json(tasks);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { title, description, goal, deliverables, priority, deadline, agentIds, isTeamProject } = await req.json();
  const task = await prisma.task.create({
    data: {
      userId: session.user.id,
      title, description: description || '', goal, deliverables: deliverables || [],
      priority: priority || 'MEDIUM', deadline: deadline ? new Date(deadline) : null,
      isTeamProject: isTeamProject || false,
      agents: agentIds?.length ? { create: agentIds.map((aid: string) => ({ agentId: aid })) } : undefined,
    },
    include: { agents: { include: { agent: true } } },
  });
  await prisma.activityLog.create({ data: { userId: session.user.id, taskId: task.id, action: 'task_created', details: `Task "${title}" created` } });
  return NextResponse.json(task);
}
