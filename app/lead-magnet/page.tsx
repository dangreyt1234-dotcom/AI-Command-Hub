import { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Download, ShieldCheck, Sparkles } from 'lucide-react';
import LeadMagnetForm from '@/components/lead-magnet-form';

export const metadata: Metadata = {
  title: 'The Solo Founder Playbook — Free | AI Command Hub',
  description:
    'A free 20-page playbook showing solo founders exactly how to use one AI team to run enquiries, follow-ups and admin — without anything touching money or customers without your approval.',
};

export default function LeadMagnetPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        {/* Hero */}
        <section className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Free · No credit card · 20 pages
          </span>
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            The Solo Founder Playbook
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-slate-600">
            A step-by-step guide to handing routine admin — enquiries, follow-ups, diary
            chasing and reporting — to a small team of AI agents, while you keep final
            approval over anything involving money, contracts or customers.
          </p>
          <Link
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-700"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download the Playbook (PDF)
          </Link>
        </section>

        {/* What&apos;s inside */}
        <section className="mt-16 rounded-2xl border border-slate-200 bg-slate-50 p-8">
          <h2 className="text-lg font-semibold text-slate-900">What&apos;s inside</h2>
          <ul className="mt-4 space-y-3 text-slate-700">
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong className="text-slate-900">The human-in-the-loop rule.</strong> How to
                set hard approval gates so AI never sends an invoice, edits a contract or
                emails a customer without your sign-off.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong className="text-slate-900">Five workflows to automate first.</strong>
                Enquiry triage, invoice chasing, diary follow-ups, weekly reporting and
                knowledge retrieval — with the exact agent prompts.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong className="text-slate-900">The cost model.</strong> When an AI agent
                pays for itself versus when it is simply an expensive toy. Real numbers for
                a solo UK business.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                <strong className="text-slate-900">The approval checklist.</strong> The exact
                questions to ask before letting any AI touch a customer-facing or
                financial task.
              </span>
            </li>
          </ul>
        </section>

        {/* Email capture */}
        <section id="get-the-playbook" className="mt-16">
          <h2 className="text-center text-2xl font-bold text-slate-900">
            Get the Playbook by email
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-slate-600">
            Enter your email and we&apos;ll send you the PDF straight away, plus one short
            note a week on running a one-person business with an AI team. Unsubscribe
            any time.
          </p>
          <div className="mt-6">
            <LeadMagnetForm />
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            We never sell or share your email. UK GDPR compliant.
          </p>
        </section>

        {/* CTA to product */}
        <section className="mt-16 border-t border-slate-200 pt-12 text-center">
          <h2 className="text-xl font-semibold text-slate-900">Ready to try it yourself?</h2>
          <p className="mx-auto mt-2 max-w-xl text-slate-600">
            AI Command Hub is the control centre that runs those workflows for you. Start
            free — no card needed.
          </p>
          <Link
            href="/pricing"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500"
          >
            Start your free trial
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </main>
  );
}
