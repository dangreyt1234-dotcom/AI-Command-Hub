// Public trust content. Only ever fill these with real, checkable material supplied by the founder.
// Empty arrays / nulls keep the matching block hidden on the website.

export type Quote = { name: string; role: string; outcome: string; photo?: string };
export type ThirdPartySignal = { label: string; href: string; date: string; image?: string };

export const founder = {
  name: 'Dante Graham-Thomas',
  role: 'Founder, AI Command Hub',
  photo: '/about/dante-graham-thomas-v1.jpg',
  // "Why I built this" — six sentences in Dante's own words. Hidden until written.
  story: [] as string[],
  // e.g. { label: 'LinkedIn', href: 'https://www.linkedin.com/in/...' } — hidden until added.
  links: [] as { label: string; href: string }[],
};

export const proof = {
  // A usage figure you can stand behind, e.g. '120 goals run this month'. Hidden while null.
  usageLine: null as string | null,
  // One-line outcome quotes from real users (photo, first name, role, specific outcome).
  quotes: [] as Quote[],
  // Review-site profile, launch badge or press feature — always with a visible date.
  thirdParty: [] as ThirdPartySignal[],
};
