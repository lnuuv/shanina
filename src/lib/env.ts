/** Environment access. Public values are inlined at build time; server values are read lazily. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
}

/** Public URL of a file in the "media" storage bucket (catalog & brand images). */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (/^https?:\/\//.test(path) || path.startsWith('/')) return path
  if (!SUPABASE_URL) return null
  return `${SUPABASE_URL}/storage/v1/object/public/media/${path.replace(/^\/+/, '')}`
}

/** Supabase Realtime for live dashboard views. Off only when explicitly disabled (e.g. a local emulator without realtime). */
export function realtimeEnabled(): boolean {
  return isSupabaseConfigured() && process.env.NEXT_PUBLIC_REALTIME !== 'off'
}

/**
 * Options for Supabase's session cookies: sent over HTTPS only in production, never with cross-site requests
 * that change data (SameSite=Lax). They are not httpOnly because the dashboard's live updates read the session
 * in the browser; XSS is kept out by React's escaping and the Content-Security-Policy instead.
 */
export const AUTH_COOKIE_OPTIONS = { path: '/', sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' }
