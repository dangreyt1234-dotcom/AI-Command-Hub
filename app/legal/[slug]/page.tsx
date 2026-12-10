import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { getSiteInfo, type SiteInfo } from '@/lib/site-info';
import { isConnectorOwner } from '@/lib/owner-connector';
import { SiteFooter, SiteHeader, policyLinks } from '@/components/landing/site-chrome';

export const dynamic = 'force-dynamic';

const UPDATED = '3 December 2026';
type Section = { h: string; body: ReactNode };
type Policy = { title: string; intro: string; sections: (s: SiteInfo, contact: ReactNode) => Section[] };

const P = ({ children }: { children: ReactNode }) => <p className="mt-3">{children}</p>;
const UL = ({ items }: { items: ReactNode[] }) => <ul className="mt-3 list-disc space-y-1.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

const policies: Record<string, Policy> = {
  privacy: {
    title: 'Privacy policy',
    intro: 'This policy explains what personal data AI Command Hub collects, why, and the rights you have under UK data protection law (the UK GDPR and the Data Protection Act 2018).',
    sections: (s, contact) => [
      { h: 'Who we are', body: <P>AI Command Hub is the data controller for the personal data described here.{s.businessDetails ? ` ${s.businessDetails}.` : ''} You can contact us about privacy at {contact}.</P> },
      { h: 'What we collect', body: <UL items={[
        <><b>Account details</b> — your name, email address and a securely hashed password.</>,
        <><b>Your workspace content</b> — businesses, tasks, chats, notes, memory and anything you or your agents create.</>,
        <><b>Usage data</b> — which agents and models were used, token counts, estimated costs and basic technical logs.</>,
        <><b>Payment details</b> — handled by Stripe. We receive your subscription status and a customer reference, never your full card number.</>,
        <><b>Connected services and keys</b> — if you connect an app or add an API key, keys are stored encrypted and connected apps are accessed read-only when an agent needs them.</>,
      ]} /> },
      { h: 'Why we use it and our lawful basis', body: <UL items={[
        'To provide the service you signed up for and run your agents (contract).',
        'To take payments and manage subscriptions (contract and legal obligation).',
        'To keep the service secure, prevent abuse and enforce budget caps (legitimate interests).',
        'To send essential service emails about your account or billing (contract).',
      ]} /> },
      { h: 'Who we share it with', body: <>
        <P>We use trusted processors only to run the service:</P>
        <UL items={[
          'Our hosting and database provider.',
          'AI model providers, which receive the text your agents send in order to produce replies.',
          'Stripe, for payments.',
          'OpenRouter, only if you connect your own OpenRouter key.',
        ]} />
        <P>We do not sell your data, and we do not use your workspace content to advertise to you. Some processors may handle data outside the UK; where they do, appropriate safeguards such as the UK International Data Transfer Addendum apply.</P>
      </> },
      { h: 'How long we keep it', body: <P>We keep your account and workspace content while your account is open. If you close your account we delete or anonymise it within 90 days, except records we must keep by law (such as payment records, usually kept for six years).</P> },
      { h: 'Your rights', body: <>
        <P>You can ask to access, correct, delete or export your data, to restrict or object to how we use it, and to withdraw consent where we rely on it. Contact us at {contact} and we will reply within one month.</P>
        <P>If you are unhappy with how we handle your data you can complain to the Information Commissioner’s Office (ico.org.uk, 0303 123 1113).</P>
      </> },
      { h: 'Cookies', body: <P>We only use essential cookies needed to keep you signed in and secure. We do not use advertising cookies.</P> },
    ],
  },
  subscriptions: {
    title: 'Subscription terms',
    intro: 'These terms explain how the free trial, monthly plans and the Founding Member Lifetime offer work.',
    sections: (s, contact) => [
      { h: 'Free trial', body: <P>New accounts get a {s.trialDays}-day free trial of every feature. No card is needed and nothing renews automatically. When the trial ends your agents pause until you choose a plan; your work is kept.</P> },
      { h: 'Monthly plans (Pro and Team)', body: <UL items={[
        'Plans are billed in advance each month through Stripe, starting on the day you subscribe.',
        'Your subscription renews automatically each month until you cancel.',
        'The price you pay is the one shown at checkout. If we change the price we will give you at least 30 days’ notice by email, and you can cancel before it applies.',
        'If a payment fails, Stripe will retry it. If it still fails, your agents may pause until the payment is updated.',
      ]} /> },
      { h: 'Founding Member Lifetime', body: <UL items={[
        'A single payment gives lifetime access to the features included in Pro, for as long as AI Command Hub is operated.',
        'Places are limited. Once they are taken the offer closes.',
        'Lifetime access is personal to the account that bought it and cannot be transferred.',
        'Lifetime access is subject to fair use of the built-in AI models through the budget caps described on the pricing page.',
      ]} /> },
      { h: 'AI usage', body: <P>Your plan includes use of the built-in AI models within your budget caps. We never charge extra for usage — when a cap is reached, work pauses. Models you use through your own OpenRouter key are billed by OpenRouter. Full details are on the <Link href="/pricing#usage" className="text-blue-400">pricing page</Link>.</P> },
      { h: 'Changes and questions', body: <P>We may update these terms and will tell you by email about any change that affects you. Questions? Contact us at {contact}.</P> },
    ],
  },
  cancellation: {
    title: 'Cancellation policy',
    intro: 'You can cancel a subscription at any time. Here is how it works.',
    sections: (s, contact) => [
      { h: 'How to cancel', body: <P>Sign in, open <b>Plan & Billing</b> and choose <b>Manage billing</b>. This opens Stripe’s secure billing portal, where you can cancel in a couple of clicks. You can also ask us to cancel for you at {contact}.</P> },
      { h: 'What happens next', body: <P>Your plan stays active until the end of the billing period you have already paid for, then it will not renew. Your work, memory and settings are kept, so you can come back later.</P> },
      { h: 'Your 14-day right to cancel', body: <P>Under the Consumer Contracts Regulations 2013, if you are a consumer you can cancel within 14 days of first subscribing or buying lifetime access. Because the service starts straight away at your request, if you cancel within those 14 days we may deduct an amount for the service you have already used.</P> },
      { h: 'Free trial', body: <P>There is nothing to cancel during the free trial — it simply ends after {s.trialDays} days.</P> },
      { h: 'Closing your account', body: <P>To close your account and delete your data entirely, contact us at {contact}. See the <Link href="/legal/privacy" className="text-blue-400">privacy policy</Link> for what we keep and why.</P> },
    ],
  },
  refunds: {
    title: 'Refund policy',
    intro: 'We want you to be happy with AI Command Hub. This policy sets out when refunds are given.',
    sections: (_s, contact) => [
      { h: 'Monthly plans', body: <P>If you cancel within 14 days of first subscribing, you can ask for a refund, less a proportionate amount for the time already used. After that, payments are not refunded for part of a month — you keep access until the end of the paid period instead.</P> },
      { h: 'Founding Member Lifetime', body: <P>You can ask for a full refund within 14 days of purchase. After 14 days the lifetime payment is non-refundable, except where the law requires otherwise.</P> },
      { h: 'If something goes wrong', body: <P>If the service is faulty or not as described, you have rights under the Consumer Rights Act 2015. Tell us and we will fix it, or give a full or partial refund where appropriate. Nothing in this policy affects your statutory rights.</P> },
      { h: 'Usage on your own keys', body: <P>Charges made by OpenRouter or any other provider on your own account are between you and that provider, and are not refundable by us.</P> },
      { h: 'How to ask for a refund', body: <P>Contact us at {contact} with the email address on your account. Approved refunds go back to the original payment method, usually within 5–10 working days.</P> },
    ],
  },
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = policies[slug];
  return { title: p ? `${p.title} — AI Command Hub` : 'AI Command Hub', icons: { icon: '/logo-mark.svg' } };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const policy = policies[slug];
  if (!policy) notFound();
  const [session, info] = await Promise.all([auth(), getSiteInfo()]);
  const signedIn = !!session?.user;
  const owner = isConnectorOwner(session?.user?.id);
  const contact: ReactNode = info.supportEmail
    ? <a href={`mailto:${info.supportEmail}`} className="text-blue-400" suppressHydrationWarning>{info.supportEmail}</a>
    : <span>the support email shown on your payment receipts</span>;

  return (
    <div className="min-h-screen bg-[#060B18] text-slate-200 antialiased">
      <SiteHeader signedIn={signedIn} />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-14">
        <nav className="flex flex-wrap gap-2" aria-label="Policies">
          {policyLinks.map(l => (
            <Link key={l.href} href={l.href} className={`rounded-full px-3 py-1.5 text-sm ring-1 ${l.href.endsWith(slug) ? 'bg-blue-500/15 text-blue-200 ring-blue-400/30' : 'bg-white/5 text-slate-400 ring-white/10 hover:text-white'}`}>{l.label}</Link>
          ))}
        </nav>
        {owner && (
          <div className="mt-6 rounded-xl bg-amber-400/10 p-4 text-sm text-amber-100 ring-1 ring-amber-400/30">
            Only you can see this note: these policies are a starting template. Please have them checked by a solicitor, and add your contact email and business details in <Link href="/dashboard/billing" className="underline">Plan & Billing</Link>{info.supportEmail ? '' : ' (no contact email is set yet)'}.
          </div>
        )}
        <h1 className="mt-8 font-display text-4xl font-extrabold tracking-tight text-white">{policy.title}</h1>
        <p className="mt-2 text-sm text-slate-500">Last updated {UPDATED}</p>
        <p className="mt-6 text-lg leading-relaxed text-slate-300">{policy.intro}</p>
        <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-slate-300">
          {policy.sections(info, contact).map(sec => (
            <section key={sec.h}>
              <h2 className="font-display text-xl font-semibold text-white">{sec.h}</h2>
              {sec.body}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter signedIn={signedIn} />
    </div>
  );
}
