'use client';
import { analytics } from '@heycatch/sdk';

// Module scope: runs once when the client bundle evaluates, on every page.
analytics.init({
  projectKey: 'hck_pk_7Ux0LEjSTXIk_aYGB8YzDKyl0dCi8JqN',
  install: { framework: 'nextjs', frameworkVersion: '16', agent: 'other' },
});

export function HeyCatchInit() {
  return null;
}
