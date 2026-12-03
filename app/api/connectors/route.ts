export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { CONNECTORS } from '@/lib/catalog';
import { getOwnerConnectorToken, isConnectorOwner } from '@/lib/owner-connector';

export const maxDuration = 120;
type State = 'connected' | 'not_connected' | 'unknown';
let statusCache: { at: number; data: { id: string; connected: boolean; state: State }[] } | null = null;

async function checkAll() {
  const out: State[] = new Array(CONNECTORS.length);
  let next = 0;
  const worker = async () => {
    while (next < CONNECTORS.length) {
      const i = next++;
      const c = CONNECTORS[i];
      const svc = c.via ?? c.service;
      let r = await getOwnerConnectorToken(svc, c.generic);
      if (!r.ok && r.status !== 400) r = await getOwnerConnectorToken(svc, c.generic);
      out[i] = r.ok ? 'connected' : r.status === 400 ? 'not_connected' : 'unknown';
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return CONNECTORS.map((c, i) => ({ id: c.id, connected: out[i] === 'connected', state: out[i] }));
}

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const owner = isConnectorOwner(userId);
  if (!owner) return NextResponse.json({ owner: false, connectors: CONNECTORS, status: [] });
  const refresh = new URL(req.url).searchParams.get('refresh') === '1';
  if (refresh || !statusCache || Date.now() - statusCache.at > 120_000) {
    statusCache = { at: Date.now(), data: await checkAll() };
  }
  return NextResponse.json({ owner: true, connectors: CONNECTORS, status: statusCache.data, checkedAt: new Date(statusCache.at).toISOString() });
}
