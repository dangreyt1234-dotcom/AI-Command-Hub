import { prisma } from '@/lib/db';
import { listPlans } from '@/lib/billing';
import { MODEL_COST_PER_1K, MODEL_MAP } from '@/lib/types';

export type PublicTier = {
  key: 'TRIAL' | 'PRO' | 'TEAM' | 'LIFETIME';
  name: string;
  description: string;
  amountPence: number | null;
  interval: string | null;
  onSale: boolean;
};

/** Founding-member places: lifetime purchases so far vs the owner's cap (null = no cap). */
export async function foundingStatus() {
  const s = await prisma.globalSettings.findUnique({ where: { id: 'global' } });
  const limit = s?.foundingLimit ?? null;
  const sold = await prisma.user.count({ where: { lifetimeAccess: true } });
  return { limit, sold, left: limit == null ? null : Math.max(0, limit - sold), soldOut: limit != null && sold >= limit };
}

export async function getSiteInfo() {
  const [settings, plans, founding] = await Promise.all([
    prisma.globalSettings.findUnique({ where: { id: 'global' } }),
    listPlans(false),
    foundingStatus(),
  ]);
  const trialDays = settings?.trialDays ?? 14;
  const tiers: PublicTier[] = [
    { key: 'TRIAL', name: 'Free trial', description: `Every feature free for ${trialDays} days. No card needed.`, amountPence: 0, interval: null, onSale: true },
    ...plans.map(p => ({
      key: p.key,
      name: p.key === 'LIFETIME' && p.name === 'Lifetime' ? 'Founding Member Lifetime' : p.name,
      description: p.description,
      amountPence: p.amountPence,
      interval: p.interval,
      onSale: p.active && p.ready && p.amountPence != null && !(p.key === 'LIFETIME' && founding.soldOut),
    })),
  ];
  const rates = (['CHEAP', 'STANDARD', 'STRONG'] as const).map(t => ({
    tier: t,
    model: MODEL_MAP[t],
    perMillion: MODEL_COST_PER_1K[t] * 1000,
  }));
  return {
    trialDays,
    tiers,
    founding,
    supportEmail: settings?.supportEmail || null,
    businessDetails: settings?.businessDetails || null,
    dailyCap: settings?.dailyBudgetCap ?? 10,
    monthlyCap: settings?.monthlyBudgetCap ?? 100,
    rates,
  };
}
export type SiteInfo = Awaited<ReturnType<typeof getSiteInfo>>;
