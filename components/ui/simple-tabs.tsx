'use client';
import { cn } from '@/lib/utils';

export type TabItem = { value: string; label: string; count?: number };

/** Minimal underline tabs used across the dashboard to keep long lists out of sight. */
export function SimpleTabs({ tabs, value, onChange, className }: { tabs: TabItem[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={cn('flex gap-1 border-b border-border overflow-x-auto', className)}>
      {tabs.map(t => (
        <button key={t.value} type="button" onClick={() => onChange(t.value)}
          className={cn('px-3 sm:px-4 py-2 text-sm border-b-2 -mb-px whitespace-nowrap transition-colors',
            value === t.value ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
          {t.label}{typeof t.count === 'number' && <span className="ml-1.5 text-xs opacity-70">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
