import Link from 'next/link';
import Image from 'next/image';
import { Logo } from './logo';
import { founder } from '@/lib/site-content';
import { vsPages } from '@/lib/vs';
import { blogHasArticles } from '@/lib/heycatch-blog';
import { SubscribeForm } from './subscribe-form';

const nav = [
  { href: '/#features', label: 'Features' },
  { href: '/#emails-automations', label: 'Automations' },
  { href: '/#demo', label: 'Demo' },
  { href: '/examples', label: 'Examples' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/blog', label: 'Blog' },
];

export const policyLinks = [
  { href: '/legal/privacy', label: 'Privacy' },
  { href: '/legal/subscriptions', label: 'Subscriptions' },
  { href: '/legal/cancellation', label: 'Cancellation' },
  { href: '/legal/refunds', label: 'Refunds' },
];

export async function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const showBlog = await blogHasArticles();
  const links = nav.filter(n => n.href !== '/blog' || showBlog);
  return (
    <header className="sticky top-0 z-40 px-3 pt-3">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full bg-[#0b1224]/75 px-5 py-2.5 shadow-lg shadow-black/20 ring-1 ring-white/10 backdrop-blur-xl">
        <Link href="/" aria-label="AI Command Hub home"><Logo /></Link>
        <div className="hidden items-center gap-8 text-sm text-slate-400 md:flex">
          {links.map(n => <Link key={n.href} href={n.href} className="hover:text-white">{n.label}</Link>)}
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <Link href="/pricing" className="rounded-lg px-2.5 py-2 text-sm text-slate-300 hover:text-white md:hidden">Pricing</Link>
          {!signedIn && <Link href="/login" className="rounded-lg px-2.5 py-2 text-sm text-slate-300 hover:text-white">Sign in</Link>}
          <Link href={signedIn ? '/dashboard' : '/signup'} className="whitespace-nowrap rounded-full bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 hover:bg-indigo-400">
            {signedIn ? 'Dashboard' : 'Start free trial — No card needed'}
          </Link>
        </div>
      </nav>
    </header>
  );
}

export async function SiteFooter({ signedIn }: { signedIn: boolean }) {
  const showBlog = await blogHasArticles();
  return (
    <footer className="bg-[#040812] py-12">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-5 text-center sm:flex-row sm:justify-between sm:text-left">
        <Logo />
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-400">
          <Link href="/pricing" className="hover:text-white">Pricing</Link>
          <Link href="/examples" className="hover:text-white">Examples</Link>
          <Link href="/about" className="hover:text-white">About</Link>
          {showBlog && <Link href="/blog" className="hover:text-white">Blog</Link>}
          {signedIn ? <Link href="/dashboard" className="hover:text-white">Dashboard</Link> : <Link href="/login" className="hover:text-white">Sign in</Link>}
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-6xl flex-col items-center gap-3 px-5">
        <p className="text-sm font-semibold text-slate-200">Get AI agent playbook + product updates</p>
        <SubscribeForm />
      </div>
      <div className="mx-auto mt-6 flex max-w-6xl flex-wrap justify-center gap-x-5 gap-y-1 px-5 text-xs text-slate-500 sm:justify-start">
        {vsPages.map(v => <Link key={v.slug} href={`/vs/${v.slug}`} className="hover:text-slate-300">{v.title}</Link>)}
      </div>
      <div className="mx-auto mt-6 flex max-w-6xl flex-col items-center gap-3 px-5 text-xs text-slate-500 sm:flex-row sm:justify-between">
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
          <Link href="/about" className="inline-flex items-center gap-2 hover:text-slate-300">
            <span className="relative h-6 w-6 overflow-hidden rounded-full bg-slate-800"><Image src={founder.photo} alt={founder.name} fill sizes="24px" className="object-cover" /></span>
            Built by {founder.name}
          </Link>
          {policyLinks.map(p => <Link key={p.href} href={p.href} className="hover:text-slate-300">{p.label}</Link>)}
        </div>
        <p>© 2026 AI Command Hub</p>
      </div>
    </footer>
  );
}
