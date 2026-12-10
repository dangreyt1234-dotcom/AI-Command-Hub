import { getSiteInfo } from '@/lib/site-info';
import { siteUrl } from '@/lib/site-url';
import { vsPages } from '@/lib/vs';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [base, info] = await Promise.all([siteUrl(), getSiteInfo()]);
  const plans = info.tiers.map(t => {
    const price = t.key === 'TRIAL' ? `free for ${info.trialDays} days, no card needed` : t.onSale && t.amountPence != null ? `£${(t.amountPence / 100).toFixed(2)}${t.interval ? ` per ${t.interval}` : ' one-off'}` : 'coming soon';
    return `- ${t.name}: ${price}`;
  }).join('\n');
  const body = `# AI Command Hub

> One command centre for a team of 17 AI agents, built for solo founders and small teams who run the whole business themselves. Give it a goal and an Overseer plans the work, hands it to specialist agents, runs it and reports back. Nothing that costs money or reaches customers happens without the user's approval.

## Key facts
- 1 Overseer and 16 configurable specialist agents (strategy, research, copy, financial modelling, legal, marketing, sales, product, engineering, QA, design and more)
- Hard approval gates for spending, contracts, company registration, financial decisions, publishing and customer contact
- Budget caps per agent, per loop and overall, tracked in pounds sterling
- No code needed

## Plans (GBP)
${plans}

## Pages
- [Home](${base}/)
- [Pricing](${base}/pricing)
- [Real agent outputs](${base}/examples)
- [About the founder](${base}/about)
${vsPages.map(v => `- [${v.title}](${base}/vs/${v.slug})`).join('\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
