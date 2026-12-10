export const dynamic = 'force-dynamic';
import Link from 'next/link';
import { prisma } from '@/lib/db';

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  let done = false;
  if (t && t.length < 64) {
    const r = await prisma.subscriber.updateMany({ where: { unsubToken: t }, data: { status: 'UNSUBSCRIBED' } }).catch(() => ({ count: 0 }));
    done = r.count > 0;
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#060B18] px-5">
      <div className="max-w-md rounded-2xl bg-white/[0.03] p-8 text-center ring-1 ring-white/10">
        <h1 className="font-display text-2xl font-bold text-white">{done ? 'You’ve been unsubscribed' : 'Link not recognised'}</h1>
        <p className="mt-3 text-slate-400">{done ? 'You won’t receive any more emails from AI Command Hub.' : 'This unsubscribe link is invalid or has expired. Reply to any email we sent and we’ll remove you straight away.'}</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-white/5 px-5 py-3 font-semibold text-white ring-1 ring-white/10 hover:bg-white/10">Back to the home page</Link>
      </div>
    </main>
  );
}
