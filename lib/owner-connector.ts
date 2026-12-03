// Fetches short-lived tokens for the app owner's connected accounts (one-click connectors).
// Tokens are cached in memory only and never logged or stored.
type Cached = { token: string; exp: number };
const cache = new Map<string, Cached>();

export type ConnectorTokenResult = { ok: true; token: string } | { ok: false; status: number; error: string };

export async function getOwnerConnectorToken(service: string, genericOauthService?: string): Promise<ConnectorTokenResult> {
  const key = `${service}:${genericOauthService ?? ''}`;
  const hit = cache.get(key);
  if (hit && hit.exp - 60_000 > Date.now()) return { ok: true, token: hit.token };
  const apiKey = process.env.ABACUSAI_API_KEY;
  if (!apiKey) return { ok: false, status: 500, error: 'Connector service not configured' };
  try {
    const res = await fetch('https://api.abacus.ai/api/_getViewerConnectorToken', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(genericOauthService ? { service, genericOauthService } : { service }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    const j: any = await res.json().catch(() => ({}));
    const r = j?.result ?? j;
    const token = r?.access_token ?? r?.accessToken ?? r?.token;
    if (!res.ok || j?.success === false || !token) return { ok: false, status: res.status === 200 ? 400 : res.status, error: j?.error ?? 'Not connected' };
    const exp = r?.expires_at ? new Date(r.expires_at).getTime() : Date.now() + 30 * 60_000;
    cache.set(key, { token, exp: Number.isFinite(exp) ? exp : Date.now() + 30 * 60_000 });
    return { ok: true, token };
  } catch (e: any) {
    return { ok: false, status: 502, error: e?.name === 'TimeoutError' ? 'Timed out' : 'Connector check failed' };
  }
}

export function isConnectorOwner(userId?: string | null) {
  if (!userId) return false;
  const ids = (process.env.CONNECTOR_OWNER_USER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return ids.includes(userId);
}
