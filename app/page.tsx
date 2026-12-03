import type { Metadata } from 'next';
import { auth } from '@/auth';
import { Landing } from '@/components/landing/landing';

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
  const session = await auth();
  return <Landing signedIn={!!session?.user} />;
}
