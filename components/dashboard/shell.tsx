'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Brain, Home, Bot, ListTodo, RefreshCw, MessageSquare, Shield, Lightbulb, Database, BarChart3, Briefcase, Settings, LogOut, Menu, X, ClipboardList, Newspaper, Users, Wrench, Cpu, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LiveWorkDock } from './live-work';

const NAV_ITEMS = [
  { label: 'Home', href: '/dashboard', icon: Home },
  { label: 'Agents', href: '/dashboard/agents', icon: Bot },
  { label: 'Live Work', href: '/dashboard/live', icon: Activity },
  { label: 'Tasks', href: '/dashboard/tasks', icon: ListTodo },
  { label: 'Loops', href: '/dashboard/loops', icon: RefreshCw },
  { label: 'Chat', href: '/dashboard/chat', icon: MessageSquare },
  { label: 'Approvals', href: '/dashboard/approvals', icon: Shield },
  { label: 'Actions', href: '/dashboard/instructions', icon: Lightbulb },
  { label: 'Needs Your Action', href: '/dashboard/action-needed', icon: ClipboardList },
  { label: 'Overseer Briefing', href: '/dashboard/briefing', icon: Newspaper },
  { label: 'Blackboard', href: '/dashboard/blackboard', icon: Users },
  { label: 'Tool Hub', href: '/dashboard/tools', icon: Wrench },
  { label: 'LLM Hub', href: '/dashboard/llm', icon: Cpu },
  { label: 'Memory', href: '/dashboard/memory', icon: Database },
  { label: 'Business', href: '/dashboard/business', icon: Briefcase },
  { label: 'Usage', href: '/dashboard/usage', icon: BarChart3 },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
];

export function DashboardShell({ user, children }: { user: any; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const refresh = () => fetch('/api/approvals/count').then(r => r.ok ? r.json() : null).then(d => { if (d) setPending(d.pending ?? 0); }).catch(e => console.error(e));
    refresh();
    const t = setInterval(refresh, 30000);
    window.addEventListener('approvals-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(t); window.removeEventListener('approvals-changed', refresh); window.removeEventListener('focus', refresh); };
  }, [pathname]);

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />}
      {/* Sidebar */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border transform transition-transform duration-200 md:relative md:translate-x-0',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="flex items-center gap-2 p-4 border-b border-border">
          <Brain className="h-6 w-6 text-primary" />
          <span className="font-display font-bold text-sm">AI Command Centre</span>
          <button className="ml-auto md:hidden" onClick={() => setSidebarOpen(false)}><X className="h-5 w-5" /></button>
        </div>
        <nav className="p-2 space-y-1 overflow-y-auto h-[calc(100vh-120px)]">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href));
            return (
              <button key={item.href} onClick={() => { router.push(item.href); setSidebarOpen(false); }}
                className={cn('flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm transition-colors',
                  isActive ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}>
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {item.href === '/dashboard/approvals' && pending > 0 && (
                  <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">{pending}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="absolute bottom-0 w-full p-3 border-t border-border">
          <button onClick={() => signOut({ redirectTo: '/login' })} className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
            <LogOut className="h-4 w-4" /><span>Sign Out</span>
          </button>
        </div>
      </aside>
      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 px-4 py-3 bg-card/80 backdrop-blur border-b border-border">
          <button className="md:hidden relative" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
            {pending > 0 && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-600" />}
          </button>
          <div className="flex-1" />
          <LiveWorkDock />
          {pending > 0 && (
            <button onClick={() => router.push('/dashboard/approvals')} className="flex items-center gap-1.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/40 px-3 py-1 text-xs font-semibold animate-pulse">
              <Shield className="h-3.5 w-3.5" />{pending} approval{pending === 1 ? '' : 's'} waiting
            </button>
          )}
          <span className="hidden sm:inline text-xs text-muted-foreground font-mono truncate max-w-[40%]">{user?.name ?? user?.email}</span>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}
