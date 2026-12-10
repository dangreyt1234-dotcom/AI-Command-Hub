import Stripe from 'stripe';
import { prisma } from '@/lib/db';
import { getCredential, saveCredential } from '@/lib/secrets';

// Plan slots. Prices are never set here: the owner enters them in Billing.
export const PLAN_SLOTS = [
  { key: 'PRO', tier: 'PRO', defaultName: 'Pro', recurring: true },
  { key: 'TEAM', tier: 'TEAM', defaultName: 'Team', recurring: true },
  { key: 'LIFETIME', tier: 'PRO', defaultName: 'Founding Member Lifetime', recurring: false },
] as const;
export type PlanKey = (typeof PLAN_SLOTS)[number]['key'];
export const slotFor = (key: string) => PLAN_SLOTS.find(s => s.key === key);

const ownerIds = () => (process.env.CONNECTOR_OWNER_USER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean);

// Secret key: env first, otherwise the owner's encrypted Tool Hub → Stripe credential. Never sent to the client.
async function ownerSecret(toolId: string): Promise<{ value: string; ownerId: string } | null> {
  for (const id of ownerIds()) {
    const v = await getCredential(id, toolId);
    if (v) return { value: v, ownerId: id };
  }
  return null;
}

let cached: { key: string; client: Stripe } | null = null;
export async function getStripe(): Promise<Stripe | null> {
  const key = process.env.STRIPE_SECRET_KEY || (await ownerSecret('stripe'))?.value;
  if (!key || !/^(sk|rk)_/.test(key)) return null;
  if (cached?.key !== key) cached = { key, client: new Stripe(key) };
  return cached.client;
}

export async function stripeMode(): Promise<'live' | 'test' | null> {
  const key = process.env.STRIPE_SECRET_KEY || (await ownerSecret('stripe'))?.value;
  if (!key) return null;
  return key.includes('_live_') ? 'live' : 'test';
}

export async function getWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET || (await ownerSecret('stripe-webhook'))?.value || null;
}

export async function saveWebhookSecret(ownerId: string, secret: string) {
  await saveCredential(ownerId, 'stripe-webhook', secret);
}

export async function listPlans(activeOnly: boolean) {
  const rows = await prisma.billingPlan.findMany({ where: activeOnly ? { active: true } : {} });
  return PLAN_SLOTS.map(s => {
    const r = rows.find(x => x.key === s.key);
    if (activeOnly && !r) return null;
    return {
      key: s.key,
      recurring: s.recurring,
      name: r?.name ?? s.defaultName,
      description: r?.description ?? '',
      amountPence: r?.amountPence ?? null,
      interval: s.recurring ? (r?.interval ?? 'month') : null,
      active: r?.active ?? false,
      ready: !!r?.stripePriceId,
    };
  }).filter(Boolean) as Array<{ key: PlanKey; recurring: boolean; name: string; description: string; amountPence: number | null; interval: string | null; active: boolean; ready: boolean }>;
}

// Creates (or reuses) the Stripe Price for a plan the owner has priced. Idempotent via lookup_key.
export async function ensurePrice(stripe: Stripe, key: PlanKey, name: string, amountPence: number, interval: string | null, existingPriceId: string | null) {
  const lookup = `ach_${key.toLowerCase()}_${amountPence}_${interval ?? 'once'}`;
  const found = await stripe.prices.list({ lookup_keys: [lookup], limit: 1, active: true });
  if (found.data[0]) return found.data[0].id;
  let product: string | undefined;
  if (existingPriceId) {
    try {
      const p = await stripe.prices.retrieve(existingPriceId);
      product = typeof p.product === 'string' ? p.product : p.product.id;
    } catch { /* price gone, create a fresh product */ }
  }
  if (!product) {
    const prod = await stripe.products.create({ name: `AI Command Hub ${name}`, metadata: { app: 'ai-command-hub', plan: key } });
    product = prod.id;
  } else {
    await stripe.products.update(product, { name: `AI Command Hub ${name}` }).catch(() => undefined);
  }
  const price = await stripe.prices.create({
    product,
    currency: 'gbp',
    unit_amount: amountPence,
    lookup_key: lookup,
    ...(interval ? { recurring: { interval: interval as 'month' | 'year' } } : {}),
    metadata: { app: 'ai-command-hub', plan: key },
  });
  return price.id;
}

export function stripeErrorMessage(e: any) {
  const msg = String(e?.message ?? 'Stripe request failed');
  if (e?.type === 'StripePermissionError' || /permission|restricted/i.test(msg)) {
    return 'Your Stripe restricted key does not have permission for this. In Stripe → Developers → API keys, edit the key and give it Write access to Products, Prices, Customers, Checkout Sessions, Customer portal and Webhook Endpoints, or save a full secret key in Tool Hub → Stripe.';
  }
  return msg;
}

export function periodEnd(sub: Stripe.Subscription): Date | null {
  const ts = (sub.items?.data?.[0] as any)?.current_period_end ?? (sub as any).current_period_end;
  return ts ? new Date(ts * 1000) : null;
}
