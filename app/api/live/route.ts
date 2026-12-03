import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { sweepStaleJobs } from '@/lib/live';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    await sweepStaleJobs(userId);
    const [running, recent] = await Promise.all([
      prisma.liveJob.findMany({ where: { userId, status: 'RUNNING' }, orderBy: { createdAt: 'desc' }, take: 20 }),
      prisma.liveJob.findMany({ where: { userId, status: { not: 'RUNNING' } }, orderBy: { updatedAt: 'desc' }, take: 10 }),
    ]);
    const jobs = [...running, ...recent].map(j => ({
      id: j.id, kind: j.kind, title: j.title, agentName: j.agentName, status: j.status,
      output: j.output.slice(-20000), createdAt: j.createdAt, updatedAt: j.updatedAt,
    }));
    return NextResponse.json({ running: running.length, jobs });
  } catch (e) {
    console.error('live GET failed', e);
    return NextResponse.json({ error: 'Could not load live work' }, { status: 500 });
  }
}
