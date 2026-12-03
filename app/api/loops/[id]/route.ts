export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const loop = await prisma.loop.findFirst({ where: { id, userId: session.user.id } });
  if (!loop) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await prisma.$transaction([
    prisma.activityLog.updateMany({ where: { loopId: id }, data: { loopId: null } }),
    prisma.loop.delete({ where: { id } }),
    prisma.activityLog.create({ data: { userId: session.user.id, action: 'loop_deleted', details: `Loop "${loop.name}" deleted` } }),
  ]);
  return NextResponse.json({ ok: true });
}
