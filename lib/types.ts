export type AgentStatus = 'idle' | 'working' | 'waiting_approval' | 'paused';

export interface AgentCard {
  id: string;
  name: string;
  slug: string;
  role: string;
  avatar: string;
  modelTier: string;
  isActive: boolean;
  isOverseer: boolean;
  status?: AgentStatus;
  budgetCap: number;
  budgetUsed: number;
}

export const APPROVAL_CATEGORIES = [
  'SPENDING',
  'COMPANY_REGISTRATION',
  'CONTRACT',
  'FINANCIAL_DECISION',
  'PUBLIC_PUBLISHING',
  'CUSTOMER_CONTACT',
  'SENSITIVE_ACCESS',
] as const;

export const APPROVAL_LABELS: Record<string, string> = {
  SPENDING: 'Spending Money',
  COMPANY_REGISTRATION: 'Register/Close Company',
  CONTRACT: 'Sign Contract',
  FINANCIAL_DECISION: 'Financial/Investment Decision',
  PUBLIC_PUBLISHING: 'Publish Public Claims/Ads',
  CUSTOMER_CONTACT: 'Contact Customers at Scale',
  SENSITIVE_ACCESS: 'Access Sensitive Data',
};

export const MODEL_MAP: Record<string, string> = {
  CHEAP: 'gpt-5.4-nano',
  STANDARD: 'gpt-5.4-mini',
  STRONG: 'claude-sonnet-5',
};

export const MODEL_COST_PER_1K: Record<string, number> = {
  CHEAP: 0.0001,
  STANDARD: 0.0005,
  STRONG: 0.003,
};
