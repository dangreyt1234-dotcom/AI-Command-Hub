'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const SKIP = ['/dashboard', '/login', '/signup', '/api', '/unsubscribe'];
let last = { path: '', t: 0 };

export function visitorId() {
  try {
    let id = localStorage.getItem('ach_vid');
    if (!id) { id = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^a-z0-9-]/gi, '').slice(0, 64); localStorage.setItem('ach_vid', id); }
    return id;
  } catch { return 'anon'; }
}

/** Records one anonymous page view per public page visit (first-party, no cookies, no IP). */
export function AnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || SKIP.some(p => pathname.startsWith(p))) return;
    if (last.path === pathname && Date.now() - last.t < 3000) return; // ignore double mounts
    last = { path: pathname, t: Date.now() };
    try {
      const q = new URLSearchParams(window.location.search);
      const utm = (k: string) => { const v = q.get(`utm_${k}`); if (v) sessionStorage.setItem(`ach_utm_${k}`, v); return v ?? sessionStorage.getItem(`ach_utm_${k}`); };
      const w = window.innerWidth;
      const payload = JSON.stringify({
        path: pathname, visitorId: visitorId(), referrer: document.referrer || null,
        utmSource: utm('source'), utmMedium: utm('medium'), utmCampaign: utm('campaign'),
        device: w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop',
      });
      fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(e => console.error('track failed', e));
    } catch (e) { console.error('track failed', e); }
  }, [pathname]);
  return null;
}
