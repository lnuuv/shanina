import 'server-only'
import { createServiceClient, isServiceConfigured } from '@/lib/supabase/service'
import { clientIp } from '@/lib/request'

/**
 * Suspicious-activity log and request limits, kept in the database (public.security_events, public.rate_limits)
 * through the service-role key. Server actions reach Supabase Auth from Vercel's servers, so Supabase's own
 * per-address limits see Vercel, not the visitor: the limits below use the visitor's real address.
 * Neither helper ever throws: if the database can't be reached the request goes on and nothing is logged.
 */

export type SecurityEvent =
  | 'login_failed' | 'login_blocked' | 'signup_blocked' | 'reset_requested' | 'reset_blocked'
  | 'password_changed' | 'admin_denied' | 'admin_forbidden_action' | 'upload_rejected'
  | 'order_rate_limited' | 'track_rate_limited' | 'newsletter_rate_limited' | 'quote_rate_limited'
  | 'team_member_created' | 'team_password_set' | 'team_member_deleted'

type Severity = 'info' | 'warn' | 'high'

export async function logSecurityEvent(kind: SecurityEvent, opts: { severity?: Severity; userId?: string | null; email?: string | null; detail?: Record<string, unknown> } = {}) {
  if (!isServiceConfigured()) return
  try {
    const { error } = await createServiceClient().rpc('log_security_event', {
      p_kind: kind, p_severity: opts.severity ?? 'warn', p_ip: await clientIp(), p_user_id: opts.userId ?? null,
      p_email: opts.email ?? null, p_detail: opts.detail ?? {},
    })
    if (error) console.warn('security log failed:', error.code)
  } catch {
    // never let logging break the request
  }
}

/** Limits per bucket: at most `max` counted attempts per `windowSec`. */
export const LIMITS = {
  login_ip: { max: 20, windowSec: 15 * 60 },
  login_email: { max: 8, windowSec: 15 * 60 },
  signup_ip: { max: 6, windowSec: 60 * 60 },
  reset_ip: { max: 6, windowSec: 60 * 60 },
  reset_email: { max: 3, windowSec: 60 * 60 },
  password_user: { max: 6, windowSec: 60 * 60 },
  quote_ip: { max: 300, windowSec: 10 * 60 },
  upload_user: { max: 60, windowSec: 10 * 60 },
} as const
type Bucket = keyof typeof LIMITS

/** Whether this key already used up its attempts (does not count one). */
export async function isBlocked(bucket: Bucket, key: string | null | undefined): Promise<boolean> {
  if (!key || !isServiceConfigured()) return false
  const { max, windowSec } = LIMITS[bucket]
  const { data } = await createServiceClient().rpc('rate_limit_blocked', { p_bucket: bucket, p_key: key, p_max: max, p_window_seconds: windowSec }).then((r) => r, () => ({ data: false }))
  return data === true
}

/** Counts one attempt; true when the key is now over its limit. */
export async function hitLimit(bucket: Bucket, key: string | null | undefined): Promise<boolean> {
  if (!key || !isServiceConfigured()) return false
  const { max, windowSec } = LIMITS[bucket]
  const { error } = await createServiceClient().rpc('rate_limit_hit', { p_bucket: bucket, p_key: key, p_max: max, p_window_seconds: windowSec }).then((r) => r, () => ({ error: null }))
  return error?.message === 'rate_limited'
}

export { clientIp }
