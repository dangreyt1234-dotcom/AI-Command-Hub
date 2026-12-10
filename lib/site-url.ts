import { headers } from 'next/headers';

export async function siteUrl() {
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host');
  if (host && !host.startsWith('localhost')) return `https://${host}`;
  return 'https://aicommandhub.site';
}
