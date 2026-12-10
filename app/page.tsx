import type { Metadata } from 'next';
import { auth } from '@/auth';
import { Landing } from '@/components/landing/landing';
import { listPlans } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'AI Command Hub — steer a team of AI agents to get real work done',
  description:
    'One command centre for a team of 17 AI agents. An Overseer plans, prioritises and runs the work, agents share notes, and nothing involving money, contracts or customers happens without your approval.',
  icons: { icon: '/logo-mark.svg' },
  openGraph: {
    title: 'AI Command Hub',
    description: 'Steer a whole team of AI agents from one command centre.',
    images: ['/og-image.png'],
  },
};

export default async function Home() {
  const [session, plans] = await Promise.all([auth(), listPlans(true).catch(() => [])]);
  const onSale = plans.filter(p => p.ready && p.amountPence != null).map(p => ({ key: p.key, name: p.name, description: p.description, amountPence: p.amountPence!, interval: p.interval }));
  return <Landing signedIn={!!session?.user} plans={onSale} />;
}
