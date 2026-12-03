import { APPROVAL_CATEGORIES } from './types';

// Gates fire on a concrete COMMITMENT the user would be asked to make (buy X for £Y, sign the
// contract, publish the ad), not on analysis that merely mentions costs, terms or budgets.
const MONEY = String.raw`(?:£|\$|€|gbp\s?|usd\s?)\s?\d`;
const GATE_PATTERNS: Record<string, RegExp[]> = {
  SPENDING: [
    new RegExp(String.raw`\b(buy|purchase|subscribe to|sign up for|pay for|pay|spend|order|hire|book|upgrade to)\b[^.\n]{0,80}${MONEY}`, 'i'),
    new RegExp(String.raw`${MONEY}[\d,.]*\s*(k\b)?[^.\n]{0,30}\b(per|a|\/)\s?(month|mo|year|yr|annum|week)\b[^.\n]{0,60}\b(subscription|plan|licen[cs]e|tool|service|retainer|fee)`, 'i'),
    /\b(approve|authori[sz]e)\b[^.\n]{0,30}\b(the\s)?(spend|spending|purchase|payment|budget)\b/i,
  ],
  COMPANY_REGISTRATION: [/\b(incorporate|register|form|set up)\b[^.\n]{0,30}\b(a |the |new )?(limited )?(company|ltd|llc)\b/i, /\b(close|dissolve|strike off)\b[^.\n]{0,20}\b(the )?company\b/i, /\b(file|submit|register)\b[^.\n]{0,40}\bcompanies house\b/i],
  CONTRACT: [/\b(sign|signing|countersign|enter into|execute|agree to)\b[^.\n]{0,40}\b(contract|agreement|nda|sla|lease|terms and conditions|retainer)\b/i],
  FINANCIAL_DECISION: [
    /\b(take out|apply for|borrow|secure)\b[^.\n]{0,30}\b(loan|credit line|overdraft|financing)\b/i,
    new RegExp(String.raw`\b(invest|transfer|move)\b[^.\n]{0,60}${MONEY}`, 'i'),
    /\b(sell|give up|offer)\b[^.\n]{0,30}\b(equity|shares|stake)\b/i,
    /\b(declare|pay)\b[^.\n]{0,20}\bdividends?\b/i,
  ],
  PUBLIC_PUBLISHING: [/\b(publish|launch|run|post|go live with|release)\b[^.\n]{0,40}\b(ads?|adverts?|ad campaign|press release|public announcement|sponsored post)\b/i, /\bpress release\b[^.\n]{0,40}\b(send|issue|distribute)\b/i],
  CUSTOMER_CONTACT: [/\b(email blast|mass email|bulk (email|emails|message|messages|sms))\b/i, /\b(send|email|message|contact)\b[^.\n]{0,40}\b(all|our entire|the whole)\b[^.\n]{0,20}\b(customers|clients|list|subscribers|contacts|leads)\b/i],
  SENSITIVE_ACCESS: [/\b(need|needs|require|requires|provide|share|send|grant)\b[^.\n]{0,40}\b(bank account|bank login|password|passwords|api keys?|credentials|login details|card details)\b/i],
};

export type GateHit = { category: string; snippet: string };

export function detectApprovalGate(content: string): GateHit | null {
  for (const cat of APPROVAL_CATEGORIES) {
    for (const re of GATE_PATTERNS[cat] ?? []) {
      const m = re.exec(content);
      if (m) {
        const start = Math.max(0, m.index - 30);
        const snippet = content.slice(start, m.index + m[0].length + 30).replace(/\s+/g, ' ').trim();
        return { category: cat, snippet };
      }
    }
  }
  return null;
}

export function detectApprovalNeeded(content: string): string | null {
  return detectApprovalGate(content)?.category ?? null;
}

export function isGateBypassable(): boolean {
  return false; // Hard rule: gates are NEVER bypassable
}
