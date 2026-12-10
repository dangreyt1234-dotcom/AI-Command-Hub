import { MODEL_MAP, MODEL_COST_PER_1K } from './types';
import { getCredential } from './secrets';
import { prisma } from './db';
import { getAccess, TRIAL_ENDED_MESSAGE } from './access';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const OPENROUTER_PREFIX = 'or:';
export const ABACUS_HOSTED_PREFIX = 'ab:';
export const ABACUS_HOSTED_DEFAULT_URL = 'https://routellm.abacus.ai/v1';
export const abacusChatUrl = (base?: string | null) => {
  const b = (base || ABACUS_HOSTED_DEFAULT_URL).trim().replace(/\/+$/, '');
  return b.endsWith('/chat/completions') ? b : `${b}/chat/completions`;
};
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
  if (opts.userId) {
    const access = await getAccess(opts.userId);
    if (!access.allowed) return new Response(JSON.stringify({ error: { message: TRIAL_ENDED_MESSAGE } }), { status: 402 });
  }
  const chosen = opts.model || (MODEL_MAP[opts.modelTier] ?? MODEL_MAP.STANDARD);
  const orKey = opts.userId ? await getCredential(opts.userId, 'openrouter') : null;
  if (chosen.startsWith(ABACUS_HOSTED_PREFIX)) {
    const abKey = opts.userId ? await getCredential(opts.userId, 'abacus-hosted-llm') : null;
    if (!abKey) return new Response(JSON.stringify({ error: { message: 'This agent uses your Abacus hosted LLM but no key is saved. Add it in Tool Hub → Abacus hosted LLM.' } }), { status: 401 });
    const endpoint = await getCredential(opts.userId!, 'abacus-hosted-llm-endpoint');
    const abRes = await post(abacusChatUrl(endpoint), abKey, chosen.slice(ABACUS_HOSTED_PREFIX.length) || 'route-llm', opts);
    if (abRes.status === 401 || abRes.status === 403) {
      // Key not accepted at that address (e.g. a key for the user's own Qwen server sent to Abacus because no
      // endpoint is saved). Keep agents working on Qwen 2.5 via the built-in platform, then OpenRouter.
      console.warn(`Abacus hosted LLM returned ${abRes.status}${endpoint ? '' : ' (no endpoint saved)'}; falling back to built-in Qwen 2.5`);
      const builtIn = await post('https://apps.abacus.ai/v1/chat/completions', process.env.ABACUSAI_API_KEY ?? '', 'qwen-2.5-coder-32b', opts);
      if (builtIn.ok || !orKey) return builtIn.ok ? builtIn : abRes;
      const fb = await openRouter(orKey, 'qwen/qwen-2.5-72b-instruct', opts);
      if (fb.ok) return fb;
      const why = fb.status === 402 ? 'your OpenRouter balance is empty (top it up at openrouter.ai)' : `OpenRouter also failed (${fb.status})`;
      return new Response(JSON.stringify({ error: { message: `Your Abacus hosted LLM key was rejected (403 Invalid API Key), and the Qwen 2.5 backup couldn't run because ${why}. Paste a fresh key into Tool Hub → Abacus hosted LLM, or set the endpoint to your own computer's https address.` } }), { status: 403 });
    }
    return abRes;
  }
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
  if (t.includes(TRIAL_ENDED_MESSAGE)) return TRIAL_ENDED_MESSAGE;
  if (res.status === 403 && /GenericPermissionDeniedError/.test(t)) return 'Your Abacus hosted LLM key was rejected (403 Invalid API Key). Create a new key on the Abacus API Keys page and paste it into Tool Hub → Abacus hosted LLM, or set the endpoint to your own computer’s https address.';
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
  if (agent.budgetUsed >= agent.budgetCap) return { allowed: false, reason: `Agent budget cap reached (£${agent.budgetCap}) — raise it or reset the spend in Budget Caps (/dashboard/budget)` };

  const settings = await prismaClient.globalSettings.findUnique({ where: { id: 'global' } });
  if (settings) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dailyUsage = await prismaClient.usageRecord.aggregate({
      where: { userId, createdAt: { gte: today } },
      _sum: { costEstimate: true },
    });
    if ((dailyUsage._sum?.costEstimate ?? 0) >= settings.dailyBudgetCap) {
      return { allowed: false, reason: `Daily budget cap reached (£${settings.dailyBudgetCap}) — change it in Budget Caps (/dashboard/budget)` };
    }
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyUsage = await prismaClient.usageRecord.aggregate({
      where: { userId, createdAt: { gte: monthStart } },
      _sum: { costEstimate: true },
    });
    if ((monthlyUsage._sum?.costEstimate ?? 0) >= settings.monthlyBudgetCap) {
      return { allowed: false, reason: `Monthly budget cap reached (£${settings.monthlyBudgetCap}) — change it in Budget Caps (/dashboard/budget)` };
    }
  }
  return { allowed: true };
}
