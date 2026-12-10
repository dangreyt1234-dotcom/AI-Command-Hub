export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { adviseAgent, aiBuild, aiFix, connectedApps, createAutomation, createOutreachAutomation, listVersions, MAX_STEPS, restoreVersion, runAutomation, saveConnection, stopRun, suggestAutomations, testConnection, updateAutomation } from '@/lib/automations';

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  try {
    const url = new URL(req.url);
    const runId = url.searchParams.get('runId');
    if (runId) {
      const run = await prisma.automationRun.findFirst({ where: { id: runId, userId }, select: { id: true, automationId: true, status: true, log: true, currentStep: true, error: true, trigger: true, startedAt: true, finishedAt: true } });
      if (!run) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
      return NextResponse.json({ run });
    }
    const id = url.searchParams.get('id');
    if (id) {
      const [automation, runs, agents, versions] = await Promise.all([
        prisma.automation.findFirst({ where: { id, userId } }),
        prisma.automationRun.findMany({ where: { automationId: id, userId }, orderBy: { startedAt: 'desc' }, take: 20, select: { id: true, automationId: true, status: true, log: true, currentStep: true, error: true, trigger: true, startedAt: true, finishedAt: true } }),
        prisma.agent.findMany({ where: { userId, isOverseer: false }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        listVersions(userId, id, 50),
      ]);
      if (!automation) return NextResponse.json({ error: 'Automation not found' }, { status: 404 });
      return NextResponse.json({ automation, runs, agents, versions, maxSteps: MAX_STEPS });
    }
    const [connections, automations, runs, agents, apps] = await Promise.all([
      prisma.apiConnection.findMany({ where: { userId }, orderBy: { name: 'asc' } }),
      prisma.automation.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
      prisma.automationRun.findMany({ where: { userId }, orderBy: { startedAt: 'desc' }, take: 30, include: { automation: { select: { name: true } } } }),
      prisma.agent.findMany({ where: { userId, isOverseer: false }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      connectedApps(userId).catch(() => []),
    ]);
    return NextResponse.json({
      connections: connections.map(({ secretCipher, ...c }) => ({ ...c, hasSecret: !!secretCipher })),
      automations,
      runs: runs.map(r => ({ ...r, automationName: r.automation?.name ?? '' })),
      agents,
      apps,
      maxSteps: MAX_STEPS,
    });
  } catch (e: any) {
    console.error('automations GET failed', e);
    return NextResponse.json({ error: 'Could not load automations' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  try {
    switch (b.action) {
      case 'create': { const a = await createAutomation(userId, b, 'user'); return NextResponse.json({ ok: true, id: a.id }); }
      case 'update': { await updateAutomation(userId, b, 'user'); return NextResponse.json({ ok: true }); }
      case 'delete': { await prisma.automation.deleteMany({ where: { id: String(b.id ?? ''), userId } }); return NextResponse.json({ ok: true }); }
      case 'toggle': { await updateAutomation(userId, { id: b.id, isActive: !!b.isActive }, 'user'); return NextResponse.json({ ok: true }); }
      case 'run': {
        let input = b.input ?? {};
        if (typeof input === 'string') {
          try { input = input.trim() ? JSON.parse(input) : {}; } catch {
            // Plain text: pull out any email addresses and turn them into prospects.
            const emails = [...new Set((input.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []).map((e: string) => e.toLowerCase()))].slice(0, 20) as string[];
            if (!emails.length) throw new Error('The run box needs email addresses (e.g. jo@agency.co.uk) or can be left empty to search for prospects automatically');
            input = { prospects: emails.map(email => ({ email, company: email.split('@')[1].split('.')[0].replace(/^./, c => c.toUpperCase()) })) };
          }
        }
        // The owner pressing Run is the approval for the run itself; every email it drafts still waits in Approvals.
        const r = await runAutomation(userId, String(b.id ?? ''), { trigger: 'MANUAL', by: 'user', input, approved: true, background: !!b.live });
        return NextResponse.json({ ok: true, ...r });
      }
      case 'createOutreach': { const r = await createOutreachAutomation(userId, b, 'user'); return NextResponse.json({ ok: true, ...r }); }
      case 'restoreVersion': {
        const r = await restoreVersion(userId, String(b.id ?? ''), { versionId: String(b.versionId ?? '') }, 'user');
        return NextResponse.json({ ok: true, restored: r.restored });
      }
      case 'stop': { await stopRun(userId, String(b.runId ?? '')); return NextResponse.json({ ok: true }); }
      case 'suggest': { const names = await suggestAutomations(userId, 'user', String(b.focus ?? '')); return NextResponse.json({ ok: true, names }); }
      case 'advise': { const t = await adviseAgent(userId, String(b.id ?? ''), String(b.agentId ?? ''), String(b.advice ?? '')); return NextResponse.json({ ok: true, taskId: t.id }); }
      case 'acceptSuggestion': {
        const r = await prisma.automation.updateMany({ where: { id: String(b.id ?? ''), userId, suggested: true }, data: { suggested: false, isActive: true } });
        if (!r.count) throw new Error('Suggestion not found');
        return NextResponse.json({ ok: true });
      }
      case 'dismissSuggestion': { await prisma.automation.deleteMany({ where: { id: String(b.id ?? ''), userId, suggested: true } }); return NextResponse.json({ ok: true }); }
      case 'saveConnection': { const c = await saveConnection(userId, b, 'user'); return NextResponse.json({ ok: true, id: c.id }); }
      case 'deleteConnection': { await prisma.apiConnection.deleteMany({ where: { id: String(b.id ?? ''), userId } }); return NextResponse.json({ ok: true }); }
      case 'testConnection': { const r = await testConnection(userId, String(b.id ?? ''), String(b.path ?? '')); return NextResponse.json({ ok: true, result: r }); }
      case 'aiBuild': {
        const prompt = String(b.prompt ?? '').trim();
        if (!prompt) throw new Error('Describe what the automation should do');
        return NextResponse.json({ ok: true, draft: await aiBuild(userId, prompt) });
      }
      case 'aiFix': return NextResponse.json({ ok: true, fix: await aiFix(userId, String(b.runId ?? ''), b.advice ? String(b.advice) : undefined) });
      default: return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (e: any) {
    console.error('automations POST failed', b.action, e?.message);
    return NextResponse.json({ error: e?.message ?? 'Something went wrong' }, { status: 400 });
  }
}
