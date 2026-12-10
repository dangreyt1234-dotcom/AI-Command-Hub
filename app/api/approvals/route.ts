export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { decideApproval } from '@/lib/approvals';
import { continueWork } from '@/lib/workspace';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const prefs = await prisma.userPrefs.findUnique({ where: { userId: session.user.id } });
  const hours = prefs?.approvalHideAfterHours ?? 0;
  const where: any = { userId: session.user.id };
  if (hours > 0) where.OR = [{ status: 'PENDING' }, { status: 'CHANGES_REQUESTED' }, { updatedAt: { gte: new Date(Date.now() - hours * 3600000) } }];
  const approvals = await prisma.approval.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 });
  return NextResponse.json(approvals);
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id, status, reason } = await req.json();
  if (!['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  const approval = await decideApproval(session.user.id, id, status, reason);
  if (!approval) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  // Agents are listening: any decision restarts the work in the background until the next snag.
  continueWork(session.user.id, status === 'APPROVED' ? `after your approval of "${approval.title.slice(0, 80)}"` : status === 'REJECTED' ? 'after your rejection' : 'with your requested changes');
  return NextResponse.json({ ...approval, carryingOn: true });
}
