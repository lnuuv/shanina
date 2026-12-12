import 'server-only'
import { headers } from 'next/headers'

/** Real visitor IP for rate limiting (first hop of the configured forwarding header). */
export async function clientIp(): Promise<string | null> {
  const h = await headers()
  const name = (process.env.CLIENT_IP_HEADER || 'x-forwarded-for').toLowerCase()
  const raw = h.get(name) || h.get('x-real-ip')
  const ip = raw?.split(',')[0]?.trim()
  return ip && ip.length <= 64 ? ip : null
}

/** Extracts the stable error key raised by the database ("out_of_stock", "forbidden", ...). */
export function dbErrorKey(error: { message?: string; code?: string } | null | undefined): string {
  const m = error?.message?.trim() || ''
  if (error?.code === '42501' || /permission denied/i.test(m)) return 'forbidden'
  if (error?.code === '23505' || /duplicate key/i.test(m)) return 'duplicate'
  return /^[a-z_]{3,40}$/.test(m) ? m : 'generic'
}
