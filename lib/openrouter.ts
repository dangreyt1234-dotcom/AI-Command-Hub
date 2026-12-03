export type OrModel = { id: string; name: string; gbpPer1k: number; free: boolean; context: number };

const USD_TO_GBP = 0.79;
let cache: { at: number; models: OrModel[] } | null = null;

/** Public OpenRouter model list (no key needed to list), cached for 6 hours. Prices are averaged in/out, per 1,000 tokens, in GBP. */
export async function getOpenRouterModels(): Promise<OrModel[]> {
  if (cache && Date.now() - cache.at < 6 * 3600_000) return cache.models;
  try {
    const r = await fetch('https://openrouter.ai/api/v1/models', { cache: 'no-store' });
    if (!r.ok) throw new Error(`OpenRouter models ${r.status}`);
    const j = await r.json();
    const models: OrModel[] = (j.data ?? []).map((m: any) => {
      const p = Number(m.pricing?.prompt ?? 0), c = Number(m.pricing?.completion ?? 0);
      const per1k = Math.max(0, ((p + c) / 2) * 1000 * USD_TO_GBP);
      return { id: String(m.id), name: String(m.name ?? m.id), gbpPer1k: per1k, free: per1k === 0, context: Number(m.context_length ?? 0) };
    }).sort((a: OrModel, b: OrModel) => a.gbpPer1k - b.gbpPer1k || a.name.localeCompare(b.name));
    cache = { at: Date.now(), models };
    return models;
  } catch (e) {
    console.error('OpenRouter model list failed', e);
    return cache?.models ?? [];
  }
}
