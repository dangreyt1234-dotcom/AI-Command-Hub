'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Brain, Home, Bot, ListTodo, RefreshCw, MessageSquare, Shield, Lightbulb, Database, BarChart3, Briefcase, Settings, LogOut, Menu, X, ClipboardList, Newspaper, Users, Wrench, Cpu, Activity, CreditCard, LineChart, FileText, Wallet, CalendarDays, Workflow, MessageSquarePlus, Crosshair } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LiveWorkDock } from './live-work';
import { GettingStarted, GuideButton } from './getting-started';
import { analytics } from '@heycatch/sdk';
import { ThemeToggle } from '@/components/theme-toggle';

const NAV_SECTIONS = [
  { title: 'Overview', items: [
    { label: 'Home', href: '/dashboard', icon: Home },
    { label: 'Live Work', href: '/dashboard/live', icon: Activity },
    { label: 'Overseer Briefing', href: '/dashboard/briefing', icon: Newspaper },
    { label: 'Needs Your Action', href: '/dashboard/action-needed', icon: ClipboardList },
  ] },
  { title: 'Work', items: [
    { label: 'Agents', href: '/dashboard/agents', icon: Bot },
    { label: 'Tasks', href: '/dashboard/tasks', icon: ListTodo },
    { label: 'Calendar', href: '/dashboard/calendar', icon: CalendarDays },
    { label: 'Loops', href: '/dashboard/loops', icon: RefreshCw },
    { label: 'Automations', href: '/dashboard/automations', icon: Workflow },
  ] },
  { title: 'Communicate', items: [
    { label: 'Chat', href: '/dashboard/chat', icon: MessageSquare },
    { label: 'Approvals', href: '/dashboard/approvals', icon: Shield },
    { label: 'Blackboard', href: '/dashboard/blackboard', icon: Users },
    { label: 'Actions', href: '/dashboard/instructions', icon: Lightbulb },
  ] },
  { title: 'Connect', items: [
    { label: 'Tool Hub', href: '/dashboard/tools', icon: Wrench },
    { label: 'LLM Hub', href: '/dashboard/llm', icon: Cpu },
    { label: 'Memory', href: '/dashboard/memory', icon: Database },
  ] },
  { title: 'Business', items: [
    { label: 'Business', href: '/dashboard/business', icon: Briefcase },
    { label: 'Site Analytics', href: '/dashboard/analytics', icon: LineChart },
    { label: 'Prospect Finder', href: '/dashboard/prospects', icon: Crosshair },
    { label: 'Blog', href: '/dashboard/blog', icon: FileText },
    { label: 'Feedback', href: '/dashboard/feedback', icon: MessageSquarePlus },
  ] },
  { title: 'Account', items: [
    { label: 'Usage', href: '/dashboard/usage', icon: BarChart3 },
    { label: 'Budget Caps', href: '/dashboard/budget', icon: Wallet },
    { label: 'Plan & Billing', href: '/dashboard/billing', icon: CreditCard },
    { label: 'Settings', href: '/dashboard/settings', icon: Settings },
  ] },
];

export function DashboardShell({ user, children }: { user: any; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [access, setAccess] = useState<any>(null);

  useEffect(() => {
    if (user?.id) analytics.setIdentity(user.id, { email: user.email, name: user.name ?? undefined });
  }, [user?.id, user?.email, user?.name]);

  useEffect(() => {
    fetch('/api/billing/access').then(r => r.ok ? r.json() : null).then(setAccess).catch(e => console.error(e));
  }, [pathname]);
  // Release calendar items due today whenever the dashboard is open (on load and hourly).
  useEffect(() => {
    const tick = () => fetch('/api/calendar?tick=1').catch(e => console.error(e));
    tick();
    const t = setInterval(tick, 3600000);
    return () => clearInterval(t);
  }, []);
  const trialBanner = access?.enforced && (access.state === 'trial' || access.state === 'expired');

  useEffect(() => {
    const refresh = () => fetch('/api/approvals/count').then(r => r.ok ? r.json() : null).then(d => { if (d) setPending(d.pending ?? 0); }).catch(e => console.error(e));
    refresh();
    const t = setInterval(refresh, 30000);
    window.addEventListener('approvals-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(t); window.removeEventListener('approvals-changed', refresh); window.removeEventListener('focus', refresh); };
  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />}
      {/* Sidebar */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 bg-card/90 backdrop-blur-xl border-r border-border/60 transform transition-transform duration-200 md:relative md:translate-x-0',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-border/60">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-violet-500 shadow-md shadow-primary/30"><Brain className="h-5 w-5 text-white" /></span>
          <span className="leading-tight"><span className="block font-display font-bold text-sm tracking-tight">AI Command Hub</span><span className="block text-[11px] text-muted-foreground">Business operating system</span></span>
          <button className="ml-auto md:hidden" onClick={() => setSidebarOpen(false)}><X className="h-5 w-5" /></button>
        </div>
        <nav className="px-3 py-2 overflow-y-auto h-[calc(100vh-136px)]">
          {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="mb-3">
          <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">{section.title}</p>
          <div className="space-y-0.5">
          {section.items.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href));
            return (
              <button key={item.href} onClick={() => { router.push(item.href); setSidebarOpen(false); }}
                className={cn('flex items-center gap-3 w-full px-3 py-2 rounded-full text-sm transition-all',
                  isActive ? 'bg-primary text-primary-foreground font-medium shadow-md shadow-primary/25' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}>
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {item.href === '/dashboard/approvals' && pending > 0 && (
                  <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">{pending}</span>
                )}
              </button>
            );
          })}
          </div>
          </div>
          ))}
        </nav>
        <div className="absolute bottom-0 w-full p-3 border-t border-border/60">
          <button onClick={() => { analytics.resetIdentity(); signOut({ redirectTo: '/login' }); }} className="flex items-center gap-2 w-full px-3 py-2 rounded-full text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
            <LogOut className="h-4 w-4" /><span>Sign Out</span>
          </button>
        </div>
      </aside>
      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-2 sm:gap-3 px-4 py-3 bg-background/70 backdrop-blur-xl border-b border-border/60">
          <button className="md:hidden relative" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
            {pending > 0 && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-600" />}
          </button>
          <div className="flex-1" />
          <GuideButton />
          <LiveWorkDock />
          {pending > 0 && (
            <button onClick={() => router.push('/dashboard/approvals')} className="flex items-center gap-1.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40 px-3 py-1 text-xs font-semibold animate-pulse">
              <Shield className="h-3.5 w-3.5" />{pending} approval{pending === 1 ? '' : 's'} waiting
            </button>
          )}
          <ThemeToggle />
          <span className="hidden sm:flex items-center gap-2 rounded-full border border-border/70 bg-card pl-1 pr-3 py-1 shadow-sm max-w-[40%]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary text-[11px] font-bold">{(user?.name ?? user?.email ?? '?').charAt(0).toUpperCase()}</span>
            <span className="text-xs font-medium truncate">{user?.name ?? user?.email}</span>
          </span>
        </header>
        {trialBanner && (
          <button onClick={() => router.push('/dashboard/billing')} className={cn('w-full px-4 py-2 text-xs font-medium text-center', access.state === 'expired' ? 'bg-red-600/15 text-red-400' : 'bg-primary/10 text-primary')}>
            {access.state === 'expired' ? 'Your free trial has ended — agents are paused. Upgrade to keep them running →' : `${access.daysLeft} day${access.daysLeft === 1 ? '' : 's'} left in your free trial — Upgrade →`}
          </button>
        )}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">{children}</div>
      </main>
      <GettingStarted userId={user?.id} />
    </div>
  );
}
