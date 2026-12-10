import { prisma } from './db';
import { isConnectorOwner } from './owner-connector';

export const PAID_STATUSES = ['active', 'trialing', 'past_due'];
export const TRIAL_ENDED_MESSAGE = 'Your free trial has ended. Upgrade in Plan & Billing to keep your agents running.';

export type Access = {
  state: 'owner' | 'paid' | 'trial' | 'expired';
  allowed: boolean;
  enforced: boolean; // true once at least one paid plan is on sale
  trialEndsAt: Date | null;
  daysLeft: number | null;
  trialDays: number;
};

export async function getTrialDays() {
  const s = await prisma.globalSettings.findUnique({ where: { id: 'global' }, select: { trialDays: true } });
  return s?.trialDays ?? 14;
}

export async function plansOnSale() {
  return prisma.billingPlan.count({ where: { active: true, stripePriceId: { not: null }, amountPence: { not: null } } });
}

/**
 * Free trial rule: every account gets a trial of the owner-set length. Accounts created before the
 * trial existed start their trial the first time they are checked. When the trial ends, agent work is
 * blocked unless the user has an active subscription or lifetime access — but only while a paid plan
 * is actually on sale (otherwise nobody could upgrade). The owner is always exempt.
 */
export async function getAccess(userId: string): Promise<Access> {
  const [trialDays, onSale, user] = await Promise.all([
    getTrialDays(),
    plansOnSale(),
    prisma.user.findUnique({ where: { id: userId }, select: { trialEndsAt: true, lifetimeAccess: true, subscriptionStatus: true } }),
  ]);
  const enforced = onSale > 0;
  const base = { enforced, trialDays };
  if (isConnectorOwner(userId)) return { ...base, state: 'owner', allowed: true, trialEndsAt: null, daysLeft: null };
  if (user?.lifetimeAccess || PAID_STATUSES.includes(user?.subscriptionStatus ?? '')) {
    return { ...base, state: 'paid', allowed: true, trialEndsAt: user?.trialEndsAt ?? null, daysLeft: null };
  }
  let trialEndsAt = user?.trialEndsAt ?? null;
  if (user && !trialEndsAt) {
    trialEndsAt = new Date(Date.now() + trialDays * 86400000);
    await prisma.user.update({ where: { id: userId }, data: { trialEndsAt } });
  }
  const msLeft = trialEndsAt ? trialEndsAt.getTime() - Date.now() : 0;
  if (msLeft > 0) return { ...base, state: 'trial', allowed: true, trialEndsAt, daysLeft: Math.ceil(msLeft / 86400000) };
  return { ...base, state: 'expired', allowed: !enforced, trialEndsAt, daysLeft: 0 };
}
