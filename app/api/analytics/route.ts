export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { isConnectorOwner } from '@/lib/owner-connector';
import { getSiteStats } from '@/lib/analytics';

const csvCell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString() : String(v ?? '');
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; // stop spreadsheet formula injection
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  if (!isConnectorOwner(session.user.id)) return NextResponse.json({ error: 'Owner only' }, { status: 403 });
  const url = new URL(req.url);
  if (url.searchParams.get('csv') === 'subscribers') {
    const subs = await prisma.subscriber.findMany({ orderBy: { createdAt: 'desc' } });
    const rows = [['email', 'name', 'status', 'source', 'subscribed_at', 'unsubscribe_link'], ...subs.map(s => [s.email, s.name, s.status, s.source, s.createdAt, `${url.origin}/unsubscribe?t=${s.unsubToken}`])];
    return new NextResponse(rows.map(r => r.map(csvCell).join(',')).join('\r\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="mailing-list-${new Date().toISOString().slice(0, 10)}.csv"` },
    });
  }
  const days = Number(url.searchParams.get('days') ?? 30);
  const [stats, subscribers, emails] = await Promise.all([
    getSiteStats(days),
    prisma.subscriber.findMany({ orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, email: true, name: true, status: true, source: true, createdAt: true } }),
    prisma.outboundEmail.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, agentName: true, to: true, subject: true, status: true, error: true, createdAt: true, sentAt: true } }),
  ]);
  return NextResponse.json({ stats, subscribers, emails });
}
