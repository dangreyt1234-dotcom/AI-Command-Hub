import { Figtree, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { ChunkLoadErrorHandler } from '@/components/chunk-load-error-handler';
import { SessionProvider } from 'next-auth/react';
import { AnalyticsTracker } from '@/components/analytics-tracker';
import { HeyCatchInit } from '@/components/heycatch-init';
import { FeedbackWidget } from '@/components/feedback-widget';

export const dynamic = 'force-dynamic';

const figtree = Figtree({ subsets: ['latin'], variable: '--font-sans' });
const figtreeDisplay = Figtree({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-display' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000'),
  title: 'AI Business Command Centre',
  description: 'Your AI-powered business command centre with 17 specialist agents',
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/icon-192.png',
  },
  openGraph: {
    images: ['/og-image.png'],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'AI Command Centre',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#5b6cf5',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script src="https://apps.abacus.ai/chatllm/appllm-lib.js" />
      </head>
      <body className={`${figtree.variable} ${figtreeDisplay.variable} ${jetbrainsMono.variable} font-sans`}>
        <HeyCatchInit />
        <SessionProvider>
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
            {children}
            <Toaster />
            <ChunkLoadErrorHandler />
            <AnalyticsTracker />
            <FeedbackWidget />
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
