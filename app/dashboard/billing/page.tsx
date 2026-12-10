'use client';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, Crown, ExternalLink, Loader2, Settings2, ShieldCheck, Webhook } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { FadeIn } from '@/components/ui/animate';

type Plan = { key: string; recurring: boolean; name: string; description: string; amountPence: number | null; interval: string | null; active: boolean; ready: boolean };
const gbp = (p: number) => `£${(p / 100).toLocaleString('en-GB', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

async function post(url: string, body: any) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? 'Something went wrong');
  return j;
}

function PlanEditor({ plan, onSaved }: { plan: Plan; onSaved: () => void }) {
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description);
  const [amount, setAmount] = useState(plan.amountPence != null ? String(plan.amountPence / 100) : '');
  const [interval, setIntervalValue] = useState(plan.interval ?? 'month');
  const [active, setActive] = useState(plan.active);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await post('/api/billing', { action: 'savePlan', key: plan.key, name, description, amount, interval, active }); toast.success(`${name} saved`); onSaved(); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl bg-muted/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{plan.recurring ? 'Subscription' : 'One-time payment'} · {plan.key}</p>
        <label className="flex items-center gap-2 text-xs">{active ? 'On sale' : 'Off'}<Switch checked={active} onCheckedChange={setActive} /></label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input value={name} onChange={e => setName(e.target.value)} placeholder="Plan name" />
        <div className="flex gap-2">
          <div className="relative flex-1"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">£</span>
            <Input className="pl-7" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Your price" /></div>
          {plan.recurring && (
            <select value={interval} onChange={e => setIntervalValue(e.target.value)} className="rounded-md bg-background px-2 text-sm ring-1 ring-border">
              <option value="month">/ month</option><option value="year">/ year</option>
            </select>
          )}
        </div>
      </div>
      <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Short description shown to customers (optional)" />
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{plan.ready ? 'Linked to a Stripe price' : 'Not in Stripe yet — a price is created when you save one'}</p>
        <Button size="sm" onClick={save} disabled={busy}>{busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Save</Button>
      </div>
    </div>
  );
}

function TrialEditor({ days, onSaved }: { days: number; onSaved: () => void }) {
  const [value, setValue] = useState(String(days));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await post('/api/billing', { action: 'saveTrial', days: value }); toast.success('Trial length saved'); onSaved(); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl bg-muted/40 p-4 space-y-2">
      <p className="text-sm font-medium">Free trial length</p>
      <p className="text-xs text-muted-foreground">Every new account gets this many days free. When it ends, agents stop running until the user subscribes or buys lifetime access. Nobody is blocked while no plan is on sale, and you are never limited. Changing this applies to new trials only.</p>
      <div className="flex items-center gap-2">
        <Input className="w-24" inputMode="numeric" value={value} onChange={e => setValue(e.target.value)} />
        <span className="text-sm text-muted-foreground">days</span>
        <Button size="sm" onClick={save} disabled={busy}>{busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Save</Button>
      </div>
    </div>
  );
}

function SiteDetailsEditor({ site, sold, onSaved }: { site: { foundingLimit: number | null; supportEmail: string; businessDetails: string }; sold: number; onSaved: () => void }) {
  const [limit, setLimit] = useState(site.foundingLimit != null ? String(site.foundingLimit) : '');
  const [email, setEmail] = useState(site.supportEmail);
  const [details, setDetails] = useState(site.businessDetails);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await post('/api/billing', { action: 'saveSiteDetails', foundingLimit: limit, supportEmail: email, businessDetails: details }); toast.success('Saved'); onSaved(); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl bg-muted/40 p-4 space-y-3">
      <div>
        <p className="text-sm font-medium">Founding-member places</p>
        <p className="text-xs text-muted-foreground">Limits how many lifetime places can be sold. The pricing page shows how many are left and checkout closes when they run out. Leave blank for no limit. Sold so far: {sold}.</p>
        <Input className="mt-2 w-32" inputMode="numeric" value={limit} onChange={e => setLimit(e.target.value)} placeholder="No limit" />
      </div>
      <div>
        <p className="text-sm font-medium">Policy contact details</p>
        <p className="text-xs text-muted-foreground">Shown on the privacy, subscription, cancellation and refund pages. UK law expects a contact email plus your trading name and a geographic address.</p>
        <Input className="mt-2" value={email} onChange={e => setEmail(e.target.value)} placeholder="Support email, e.g. hello@yourdomain" />
        <Input className="mt-2" value={details} onChange={e => setDetails(e.target.value)} placeholder="Trading name and address" />
      </div>
      <Button size="sm" onClick={save} disabled={busy}>{busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Save</Button>
    </div>
  );
}

export default function BillingPage() {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const load = useCallback(() => fetch('/api/billing').then(r => r.json()).then(setData).catch(() => toast.error('Could not load billing')), []);

  useEffect(() => {
    load();
    const s = new URLSearchParams(window.location.search).get('status');
    if (s === 'success') toast.success('Payment received — your plan updates in a moment.');
    if (s === 'cancelled') toast('Checkout cancelled. You have not been charged.');
    if (s === 'success') { const t = setTimeout(load, 4000); return () => clearTimeout(t); }
  }, [load]);

  const go = async (url: string, body: any, id: string) => {
    setBusy(id);
    try { const j = await post(url, body); if (j.url) window.location.href = j.url; else { toast.success('Done'); load(); } }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(null); }
  };

  if (!data) return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  const me = data.me;
  const plans: Plan[] = data.plans ?? [];
  const onSale = plans.filter(p => p.active && p.ready && p.amountPence != null);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <FadeIn>
        <h1 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight"><CreditCard className="h-5 w-5 text-primary" />Plan & Billing</h1>
        <p className="text-sm text-muted-foreground">Upgrade, manage your subscription and see your current plan</p>
      </FadeIn>

      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Your plan</p>
            <p className="flex items-center gap-2 font-display text-2xl font-bold">{me.plan === 'FREE' ? 'Free' : me.plan === 'TEAM' ? 'Team' : 'Pro'}{me.lifetime && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Lifetime</span>}</p>
            {data.access?.state === 'trial' && <p className="text-xs text-primary">Free trial: {data.access.daysLeft} day{data.access.daysLeft === 1 ? '' : 's'} left (ends {new Date(data.access.trialEndsAt).toLocaleDateString('en-GB', { timeZone: 'Europe/London' })})</p>}
            {data.access?.state === 'expired' && <p className="text-xs text-red-500">Your free trial has ended{data.access.enforced ? ' — choose a plan below to keep your agents running.' : '.'}</p>}
            {data.access?.state === 'owner' && <p className="text-xs text-muted-foreground">Owner account — never limited by the trial.</p>}
            {me.status && <p className="text-xs text-muted-foreground">Status: {me.status.replace('_', ' ')}{me.periodEnd && ` · renews ${new Date(me.periodEnd).toLocaleDateString('en-GB', { timeZone: 'Europe/London' })}`}</p>}
          </div>
          {me.hasCustomer && <Button variant="outline" onClick={() => go('/api/billing/portal', {}, 'portal')} disabled={busy === 'portal'}>{busy === 'portal' ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-1 h-4 w-4" />}Manage billing</Button>}
        </CardContent>
      </Card>

      {onSale.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-3">
          {onSale.map(p => (
            <Card key={p.key} className="flex flex-col">
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Crown className="h-4 w-4 text-primary" />{p.name}</CardTitle></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <p className="font-display text-3xl font-bold">{gbp(p.amountPence!)}<span className="text-sm font-normal text-muted-foreground">{p.recurring ? ` / ${p.interval}` : ' once'}</span></p>
                {p.description && <p className="flex-1 text-sm text-muted-foreground">{p.description}</p>}
                {p.key === 'LIFETIME' && data.founding?.left != null && <p className="text-xs font-medium text-primary">{data.founding.left} founding place{data.founding.left === 1 ? '' : 's'} left</p>}
                <Button className="mt-auto" onClick={() => go('/api/billing/checkout', { planKey: p.key }, p.key)} disabled={!!busy}>{busy === p.key && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{p.recurring ? 'Subscribe' : 'Buy now'}</Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card><CardContent className="p-5 text-sm text-muted-foreground">Paid plans are not on sale yet.</CardContent></Card>
      )}

      {data.isOwner && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Settings2 className="h-4 w-4" />Owner: pricing setup</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className={`rounded-full px-2 py-1 ${data.stripe?.configured ? 'bg-green-500/15 text-green-500' : 'bg-red-500/15 text-red-500'}`}>Stripe key: {data.stripe?.configured ? `connected (${data.stripe.mode})` : 'missing — add it in Tool Hub → Stripe'}</span>
              <span className={`rounded-full px-2 py-1 ${data.stripe?.webhook ? 'bg-green-500/15 text-green-500' : 'bg-amber-500/15 text-amber-500'}`}>Webhook: {data.stripe?.webhook ? 'signed' : 'not set up'}</span>
            </div>
            <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Prices are your decision. Nothing is on sale until you enter a price and switch a plan on. Customers pay through Stripe Checkout; card details never touch this app.</p>
            <TrialEditor days={data.access?.trialDays ?? 14} onSaved={load} />
            {data.site && <SiteDetailsEditor site={data.site} sold={data.founding?.sold ?? 0} onSaved={load} />}
            {plans.map(p => <PlanEditor key={p.key + (p.amountPence ?? '') + p.active} plan={p} onSaved={load} />)}
            <div className="rounded-xl bg-muted/40 p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-medium"><Webhook className="h-4 w-4" />Payment confirmations (webhook)</p>
              <p className="text-xs text-muted-foreground">Lets Stripe tell the app when someone pays, renews or cancels. Set it up from your live site address so Stripe calls the right URL.</p>
              <Button size="sm" variant="outline" onClick={() => go('/api/billing', { action: 'setupWebhook' }, 'wh')} disabled={busy === 'wh'}>{busy === 'wh' && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}Set up webhook automatically</Button>
              <div className="flex gap-2">
                <Input type="password" value={secret} onChange={e => setSecret(e.target.value)} placeholder="Or paste a signing secret (whsec_…)" />
                <Button size="sm" onClick={() => go('/api/billing', { action: 'saveWebhookSecret', secret }, 'whs').then(() => setSecret(''))} disabled={!secret || busy === 'whs'}>Save</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
