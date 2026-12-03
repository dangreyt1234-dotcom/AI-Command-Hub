import { MODEL_MAP, MODEL_COST_PER_1K } from './types';
import { getCredential } from './secrets';
import { prisma } from './db';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const OPENROUTER_PREFIX = 'or:';
const DEFAULT_FALLBACK = 'openai/gpt-4o-mini';

async function post(url: string, apiKey: string, model: string, opts: { messages: LLMMessage[]; stream?: boolean; maxTokens?: number }) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, 'X-Title': 'AI Command Centre' },
    body: JSON.stringify({ model, messages: opts.messages, stream: opts.stream ?? false, max_tokens: opts.maxTokens ?? 6000 }),
  });
}

const openRouter = (key: string, model: string, opts: any) => post('https://openrouter.ai/api/v1/chat/completions', key, model, opts);

/**
 * Model ids starting with "or:" go to OpenRouter using the user's own key (saved in the Tool Hub).
 * Built-in models go to the platform API; if that is out of credits or rate-limited and the user
 * has an OpenRouter key, the call automatically falls back to their chosen fallback model.
 */
export async function callLLM(opts: {
  messages: LLMMessage[];
  modelTier: string;
  stream?: boolean;
  maxTokens?: number;
  model?: string | null;
  userId?: string;
}) {
  const chosen = opts.model || (MODEL_MAP[opts.modelTier] ?? MODEL_MAP.STANDARD);
  const orKey = opts.userId ? await getCredential(opts.userId, 'openrouter') : null;
  if (chosen.startsWith(OPENROUTER_PREFIX)) {
    if (!orKey) return new Response(JSON.stringify({ error: { message: 'This agent uses an OpenRouter model but no OpenRouter API key is saved. Add it in Tool Hub → OpenRouter.' } }), { status: 401 });
    return openRouter(orKey, chosen.slice(OPENROUTER_PREFIX.length), opts);
  }
  const res = await post('https://apps.abacus.ai/v1/chat/completions', process.env.ABACUSAI_API_KEY ?? '', chosen, opts);
  if ((res.status === 429 || res.status === 402) && orKey) {
    const prefs = await prisma.userPrefs.findUnique({ where: { userId: opts.userId! } });
    const fb = (prefs?.fallbackModel || `${OPENROUTER_PREFIX}${DEFAULT_FALLBACK}`).replace(OPENROUTER_PREFIX, '');
    console.warn(`Built-in LLM returned ${res.status}; falling back to OpenRouter ${fb}`);
    return openRouter(orKey, fb, opts);
  }
  return res;
}

export async function llmErrorMessage(res: Response) {
  const t = await res.text().catch(() => '');
  if (/credits|insufficient_quota/i.test(t)) return 'The built-in AI credits have run out. Add an OpenRouter API key in Tool Hub (and optionally pick cheaper OpenRouter models in LLM Hub) to keep agents running.';
  try { return JSON.parse(t)?.error?.message ?? `AI error ${res.status}`; } catch { return `AI error ${res.status}`; }
}

export function estimateCost(tier: string, tokensIn: number, tokensOut: number): number {
  const rate = MODEL_COST_PER_1K[tier] ?? MODEL_COST_PER_1K.STANDARD;
  return ((tokensIn + tokensOut) / 1000) * rate;
}

export async function checkBudget(prismaClient: any, agentId: string, userId: string): Promise<{allowed: boolean; reason?: string}> {
  const agent = await prismaClient.agent.findUnique({ where: { id: agentId } });
  if (!agent) return { allowed: false, reason: 'Agent not found' };
  if (!agent.isActive) return { allowed: false, reason: 'Agent is paused' };
  if (agent.budgetUsed >= agent.budgetCap) return { allowed: false, reason: `Agent budget cap reached (£${agent.budgetCap})` };

  const settings = await prismaClient.globalSettings.findUnique({ where: { id: 'global' } });
  if (settings) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dailyUsage = await prismaClient.usageRecord.aggregate({
      where: { userId, createdAt: { gte: today } },
      _sum: { costEstimate: true },
    });
    if ((dailyUsage._sum?.costEstimate ?? 0) >= settings.dailyBudgetCap) {
      return { allowed: false, reason: `Daily budget cap reached (£${settings.dailyBudgetCap})` };
    }
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyUsage = await prismaClient.usageRecord.aggregate({
      where: { userId, createdAt: { gte: monthStart } },
      _sum: { costEstimate: true },
    });
    if ((monthlyUsage._sum?.costEstimate ?? 0) >= settings.monthlyBudgetCap) {
      return { allowed: false, reason: `Monthly budget cap reached (£${settings.monthlyBudgetCap})` };
    }
  }
  return { allowed: true };
}
