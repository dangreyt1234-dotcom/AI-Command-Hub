export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const task = await prisma.task.findFirst({ where: { id, userId: session.user.id } });
  if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await prisma.$transaction([
    prisma.message.updateMany({ where: { taskId: id }, data: { taskId: null } }),
    prisma.approval.updateMany({ where: { taskId: id }, data: { taskId: null } }),
    prisma.activityLog.updateMany({ where: { taskId: id }, data: { taskId: null } }),
    prisma.task.updateMany({ where: { parentId: id }, data: { parentId: null } }),
    prisma.task.delete({ where: { id } }),
    prisma.activityLog.create({ data: { userId: session.user.id, action: 'task_deleted', details: `Task "${task.title}" deleted` } }),
  ]);
  return NextResponse.json({ ok: true });
}
