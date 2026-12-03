import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AI Business Command Centre',
    short_name: 'AI Command',
    description: 'Your AI-powered business command centre with 17 specialist agents',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0a0f1e',
    theme_color: '#3b82f6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
