import type { NextConfig } from 'next'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null
const isLocalSupabase = !!supabaseUrl && ['127.0.0.1', 'localhost'].includes(supabaseUrl.hostname)

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(process.env.NODE_ENV === 'production'
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]
    : []),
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
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  experimental: { optimizePackageImports: ['lucide-react'], agentUpgrade: false },
}

export default nextConfig
