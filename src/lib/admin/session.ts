import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Locale } from '@/lib/i18n/config'
import { logSecurityEvent } from '@/lib/security'

export type Role = 'admin' | 'staff' | 'warehouse'
export type AdminSession = {
  userId: string; email: string; fullName: string | null; roles: Role[]
  can: { team: boolean; staff: boolean; warehouse: boolean; admin: boolean }
}

/**
 * Who is using the dashboard. The UI hides what a role cannot do, but every read and write is
 * checked again inside the database (require_access + RLS) — hiding a button is never the guard.
 */
export const getAdminSession = cache(async (): Promise<AdminSession | null> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.rpc('admin_session')
  const roles = ((data as { roles?: Role[] } | null)?.roles ?? []) as Role[]
  const has = (r: Role) => roles.includes(r)
  return {
    userId: user.id, email: user.email ?? '', fullName: (data as { full_name?: string } | null)?.full_name ?? null, roles,
    can: { team: roles.length > 0, admin: has('admin'), staff: has('admin') || has('staff'), warehouse: has('admin') || has('warehouse') },
  }
})

export async function requireRole(locale: Locale, need: keyof AdminSession['can']) {
  const s = await getAdminSession()
  if (!s) redirect(`/${locale}/login?next=/${locale}/admin`)
  if (!s.can[need]) {
    await logSecurityEvent('admin_denied', { userId: s.userId, email: s.email, detail: { need, roles: s.roles } })
    redirect(`/${locale}/admin?denied=1`)
  }
  return s
}
