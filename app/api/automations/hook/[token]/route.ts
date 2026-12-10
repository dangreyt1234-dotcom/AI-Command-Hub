export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { runAutomation } from '@/lib/automations';

// Public webhook trigger. Any app (Stripe, Zapier, a form, another site) can POST here to start an automation.
const hits = new Map<string, number[]>();
function limited(token: string) {
  const now = Date.now();
  const list = (hits.get(token) ?? []).filter(t => now - t < 60_000);
  list.push(now);
  hits.set(token, list);
  return list.length > 30;
}

async function handle(req: Request, params: Promise<{ token: string }>) {
  const { token } = await params;
  const auto = await prisma.automation.findFirst({ where: { webhookToken: token, isActive: true, trigger: 'WEBHOOK' } });
  if (!auto) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (limited(token)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  let input: any = Object.fromEntries(new URL(req.url).searchParams);
  if (req.method === 'POST') {
    const text = (await req.text().catch(() => '')).slice(0, 200_000);
    if (text) { try { input = { ...input, ...JSON.parse(text) }; } catch { input = { ...input, body: text }; } }
  }
  try {
    const r = await runAutomation(auto.userId, auto.id, { trigger: 'WEBHOOK', by: 'webhook', input });
    return NextResponse.json({ ok: r.status !== 'FAILED', status: r.status, runId: r.runId });
  } catch (e: any) {
    console.error('webhook automation failed', e?.message);
    return NextResponse.json({ ok: false, error: 'Automation failed' }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) { return handle(req, params); }
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) { return handle(req, params); }
