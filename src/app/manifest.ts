import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ألبان مرج الحمام — Marj Alhamam Dairy',
    short_name: 'مرج الحمام',
    description: 'Marj Alhamam Dairy — order online',
    start_url: '/ar',
    display: 'standalone',
    background_color: '#FBF8F1',
    theme_color: '#005C28',
    lang: 'ar',
    dir: 'rtl',
    icons: [
      { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
