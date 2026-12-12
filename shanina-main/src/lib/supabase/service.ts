import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/env'

/**
 * Server-only client with the service role. Used exclusively for the few operations the database
 * grants to the application server (place_order, quote_order, track_order, newsletter, staff
 * accounts). Never import this from a Client Component; `server-only` makes that a build error.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!SUPABASE_URL || !key) throw new Error('service_unavailable')
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export function isServiceConfigured() {
  return Boolean(SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)
}
