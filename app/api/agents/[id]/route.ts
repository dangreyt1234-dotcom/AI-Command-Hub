export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: session.user.id } });
  if (!agent) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(agent);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const body = await req.json();
  const agent = await prisma.agent.updateMany({ where: { id, userId: session.user.id }, data: body });
  return NextResponse.json(agent);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: session.user.id } });
  if (!agent) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (agent.isOverseer) return NextResponse.json({ error: 'The Overseer cannot be deleted' }, { status: 400 });
  await prisma.$transaction([
    prisma.message.deleteMany({ where: { agentId: id, userId: session.user.id } }),
    prisma.activityLog.updateMany({ where: { agentId: id }, data: { agentId: null } }),
    prisma.usageRecord.updateMany({ where: { agentId: id }, data: { agentId: null } }),
    prisma.agent.delete({ where: { id } }),
  ]);
  return NextResponse.json({ ok: true });
}
