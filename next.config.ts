import type { NextConfig } from 'next'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null
const isLocalSupabase = !!supabaseUrl && ['127.0.0.1', 'localhost'].includes(supabaseUrl.hostname)

const isProd = process.env.NODE_ENV === 'production'
// Vercel preview deployments load the Vercel toolbar (vercel.live); production does not.
const isPreview = process.env.VERCEL_ENV === 'preview'
const supabaseOrigin = supabaseUrl ? supabaseUrl.origin : ''
const supabaseWs = supabaseUrl ? `${supabaseUrl.protocol === 'https:' ? 'wss' : 'ws'}://${supabaseUrl.host}` : ''
const live = isPreview ? 'https://vercel.live' : ''

/**
 * Content Security Policy: the page may only load code, styles, images and connections from this site and the
 * project's Supabase. Inline scripts stay allowed because the pages are statically generated (a per-request nonce
 * would turn every cached page dynamic); the inline scripts we write ourselves never contain visitor input.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} ${live}`,
  `style-src 'self' 'unsafe-inline' ${live}`,
  `img-src 'self' data: blob: ${supabaseOrigin} ${live} ${isPreview ? 'https://vercel.com' : ''}`,
  `font-src 'self' data: ${live}`,
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs} ${isPreview ? 'https://vercel.live wss://ws-us3.pusher.com' : ''}`,
  "media-src 'self'",
  "worker-src 'self' blob:",
  `frame-src ${isPreview ? 'https://vercel.live' : "'none'"}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  ...(isProd ? ['upgrade-insecure-requests'] : []),
].map((d) => d.replace(/\s+/g, ' ').trim()).join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []),
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: supabaseUrl
      ? [{ protocol: supabaseUrl.protocol.replace(':', '') as 'http' | 'https', hostname: supabaseUrl.hostname,
           port: supabaseUrl.port, pathname: '/storage/v1/object/public/**' }]
      : [],
    // Only for the local development gateway (127.0.0.1); never in a hosted deployment.
    dangerouslyAllowLocalIP: isLocalSupabase,
  },
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Signed-in pages and API answers are never stored by shared caches or the browser's back/forward cache.
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ]
  },
  experimental: { optimizePackageImports: ['lucide-react'], agentUpgrade: false },
}

export default nextConfig
