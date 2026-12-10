export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/db';
import { OPENROUTER_PREFIX, ABACUS_HOSTED_PREFIX } from '@/lib/llm';
import { postToBlackboard, runOverseerReview } from '@/lib/workspace';
import { TOOLS, LLM_MODELS } from '@/lib/catalog';
import { saveCredential } from '@/lib/secrets';
import { getOpenRouterModels } from '@/lib/openrouter';

export const maxDuration = 300;

const validModel = async (m: unknown): Promise<string | null> => {
  if (!m || typeof m !== 'string') return null;
  if (LLM_MODELS.some(x => x.id === m)) return m;
  if (m.startsWith(OPENROUTER_PREFIX)) {
    const list = await getOpenRouterModels();
    const id = m.slice(OPENROUTER_PREFIX.length);
    return list.length === 0 || list.some(x => x.id === id) ? m : null;
  }
  if (m.startsWith(ABACUS_HOSTED_PREFIX)) return /^[\w.\-\/:@]{1,120}$/.test(m.slice(ABACUS_HOSTED_PREFIX.length)) ? m : null;
  return null;
};

async function prefsFor(userId: string) {
  return prisma.userPrefs.upsert({ where: { userId }, update: {}, create: { userId } });
}

export async function GET(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (new URL(req.url).searchParams.get('models') === 'openrouter') return NextResponse.json({ models: await getOpenRouterModels() });
  const [prefs, agents, posts, collabs, briefing, approvals, instructions, reviews, creds] = await Promise.all([
    prefsFor(userId),
    prisma.agent.findMany({ where: { userId }, orderBy: { name: 'asc' }, select: { id: true, name: true, role: true, modelTier: true, model: true, tools: true, isActive: true, isOverseer: true, budgetUsed: true, budgetCap: true } }),
    prisma.blackboardPost.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 40 }),
    prisma.collabRequest.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 40 }),
    prisma.briefing.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    prisma.approval.findMany({ where: { userId, status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 30 }),
    prisma.instruction.findMany({ where: { userId, isDone: false }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.task.findMany({ where: { userId, status: 'NEEDS_REVIEW' }, select: { id: true, title: true }, take: 30 }),
    prisma.toolCredential.findMany({ where: { userId }, select: { toolId: true, last4: true, updatedAt: true } }),
  ]);
  return NextResponse.json({ prefs, agents, posts, collabs, briefing, approvals, instructions, reviews, keys: creds, tools: TOOLS, models: LLM_MODELS });
}

export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json();
  const own = async (agentId: string) => prisma.agent.findFirst({ where: { id: agentId, userId } });

  switch (b.action) {
    case 'post':
      if (!b.title || !b.content) return NextResponse.json({ error: 'Title and content required' }, { status: 400 });
      await postToBlackboard(userId, String(b.agentName || 'You'), String(b.title), String(b.content), 'manual');
      break;
    case 'collab':
      if (!b.fromAgent || !b.toAgent || b.fromAgent === b.toAgent) return NextResponse.json({ error: 'Choose two different agents' }, { status: 400 });
      await prisma.collabRequest.create({ data: { userId, fromAgent: String(b.fromAgent), toAgent: String(b.toAgent), postId: b.postId ?? null, message: String(b.message || 'Requesting permission to use your findings.') } });
      break;
    case 'collabDecide': {
      if (!['ACCEPTED', 'DECLINED'].includes(b.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      const c = await prisma.collabRequest.findFirst({ where: { id: b.id, userId } });
      if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      await prisma.collabRequest.update({ where: { id: c.id }, data: { status: b.status, response: b.response ?? null } });
      if (b.status === 'ACCEPTED') await prisma.memory.create({ data: { userId, content: `${c.toAgent} agreed to share findings with ${c.fromAgent}: ${c.message}`.slice(0, 1000), tags: ['collab'], source: 'Blackboard' } });
      break;
    }
    case 'hideAfter': {
      const h = Number(b.hours);
      if (![0, 24, 48, 168].includes(h)) return NextResponse.json({ error: 'Invalid option' }, { status: 400 });
      await prefsFor(userId);
      await prisma.userPrefs.update({ where: { userId }, data: { approvalHideAfterHours: h } });
      break;
    }
    case 'toolConnect': {
      if (!TOOLS.some(t => t.id === b.toolId)) return NextResponse.json({ error: 'Unknown tool' }, { status: 400 });
      const p = await prefsFor(userId);
      const set = new Set(p.connectedTools);
      if (b.connected) set.add(b.toolId); else set.delete(b.toolId);
      await prisma.userPrefs.update({ where: { userId }, data: { connectedTools: [...set] } });
      break;
    }
    case 'agentTool': {
      const a = await own(b.agentId);
      if (!a || !TOOLS.some(t => t.id === b.toolId)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const set = new Set(a.tools);
      if (b.allowed) set.add(b.toolId); else set.delete(b.toolId);
      await prisma.agent.update({ where: { id: a.id }, data: { tools: [...set] } });
      break;
    }
    case 'agentModel': {
      const a = await own(b.agentId);
      if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const model = await validModel(b.model);
      if (b.model && !model) return NextResponse.json({ error: 'Unknown model' }, { status: 400 });
      await prisma.agent.update({ where: { id: a.id }, data: { model } });
      break;
    }
    case 'bulkModel': {
      const model = await validModel(b.model);
      if (b.model && !model) return NextResponse.json({ error: String(b.model).startsWith(ABACUS_HOSTED_PREFIX) ? 'That Abacus hosted model name is not valid — use the exact name your server uses, with no spaces (e.g. qwen2.5:7b).' : 'Unknown model' }, { status: 400 });
      await prisma.agent.updateMany({ where: { userId, ...(b.includeOverseer ? {} : { isOverseer: false }) }, data: { model } });
      break;
    }
    case 'fallbackModel': {
      const model = await validModel(b.model);
      if (b.model && !model?.startsWith(OPENROUTER_PREFIX)) return NextResponse.json({ error: 'Fallback must be an OpenRouter model' }, { status: 400 });
      await prefsFor(userId);
      await prisma.userPrefs.update({ where: { userId }, data: { fallbackModel: model } });
      break;
    }
    case 'saveKey': {
      const value = typeof b.value === 'string' ? b.value.trim() : '';
      if (!TOOLS.some(t => t.id === b.toolId)) return NextResponse.json({ error: 'Unknown tool' }, { status: 400 });
      if (value.length < 8) return NextResponse.json({ error: 'That key looks too short' }, { status: 400 });
      if (b.toolId === 'openrouter') {
        const check = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${value}` } }).catch(() => null);
        if (check && check.status === 401) return NextResponse.json({ error: 'OpenRouter rejected this key — check you copied all of it.' }, { status: 400 });
      }
      if (b.toolId === 'abacus-hosted-llm-endpoint') {
        try { if (new URL(value).protocol !== 'https:') throw new Error(); } catch { return NextResponse.json({ error: 'Enter a full https:// endpoint URL' }, { status: 400 }); }
      }
      await saveCredential(userId, b.toolId, value);
      const p = await prefsFor(userId);
      await prisma.userPrefs.update({ where: { userId }, data: { connectedTools: [...new Set([...p.connectedTools, b.toolId])] } });
      break;
    }
    case 'deleteKey': {
      await prisma.toolCredential.deleteMany({ where: { userId, toolId: String(b.toolId) } });
      const p = await prefsFor(userId);
      await prisma.userPrefs.update({ where: { userId }, data: { connectedTools: p.connectedTools.filter(t => t !== b.toolId) } });
      break;
    }
    case 'instructionDone':
      await prisma.instruction.updateMany({ where: { id: b.id, userId }, data: { isDone: true } });
      break;
    case 'briefing': {
      const r = await runOverseerReview(userId);
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      break;
    }
    default:
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
