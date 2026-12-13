'use server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured, SITE_URL } from '@/lib/env'
import { safeNext } from '@/lib/safe-next'
import { isLocale } from '@/lib/i18n/config'
import { looksLikePhone } from '@/lib/format'
import { GOVERNORATES } from '@/lib/jordan'

export type AuthState = { error?: string; info?: string; email?: string; full_name?: string; phone?: string; governorate?: string; area?: string; street?: string } | null

/** Where the customer lives: a known governorate, an area (from the list or typed) and a street name. */
const location = {
  governorate: z.string().refine((k) => GOVERNORATES.some((g) => g.key === k)),
  area: z.string().trim().min(1).max(80),
  street: z.string().trim().min(1).max(120),
}
const locationOf = (form: FormData) => ({ governorate: String(form.get('governorate') ?? ''), area: String(form.get('area') ?? ''), street: String(form.get('street') ?? '') })
const LOCATION_FIELDS = new Set(['governorate', 'area', 'street'])


const creds = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(8).max(72) })

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const parsed = creds.safeParse({ email: form.get('email'), password: form.get('password') })
  const email = String(form.get('email') ?? '')
  if (!parsed.success) return { error: 'invalid', email }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable', email }
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) return { error: error.status === 429 ? 'rate_limited' : 'invalid', email }
  redirect(safeNext(form.get('next'), `/${locale}/account`))
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const email = String(form.get('email') ?? '')
  const parsed = creds.extend({
    full_name: z.string().trim().min(1).max(100),
    phone: z.string().trim().max(40).refine(looksLikePhone),
    ...location,
  }).safeParse({ email: form.get('email'), password: form.get('password'), full_name: form.get('full_name'), phone: form.get('phone') ?? '', ...locationOf(form) })
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '')
    return {
      error: field === 'password' ? 'password' : field === 'full_name' ? 'invalid_name' : field === 'phone' ? 'invalid_phone' : LOCATION_FIELDS.has(field) ? 'invalid_location' : 'invalid_email',
      email, full_name: String(form.get('full_name') ?? ''), phone: String(form.get('phone') ?? ''), ...locationOf(form),
    }
  }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable', email }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email, password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, phone: parsed.data.phone, governorate: parsed.data.governorate, area: parsed.data.area, street: parsed.data.street },
      // Confirmation link → /api/auth/callback, which turns the one-time code into a session.
      emailRedirectTo: `${SITE_URL}/api/auth/callback?locale=${locale}&next=${encodeURIComponent(safeNext(form.get('next'), `/${locale}/account`))}`,
    },
  })
  if (error) return { error: error.status === 429 ? 'rate_limited' : 'signup_failed', email }
  // With email confirmation enabled there is no session yet.
  if (!data.session) return { info: 'check_email', email }
  redirect(safeNext(form.get('next'), `/${locale}/account`))
}

export async function signOut(form: FormData) {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  if (isSupabaseConfigured()) await (await createClient()).auth.signOut()
  redirect(`/${locale}`)
}

export type ProfileState = { ok?: boolean; error?: string; field?: string } | null

/** The signed-in customer edits their own name and mobile number (RLS: own row only). */
export async function updateProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const parsed = z.object({
    full_name: z.string().trim().min(1).max(100),
    phone: z.string().trim().max(40).refine(looksLikePhone),
    ...location,
  }).safeParse({ full_name: form.get('full_name') ?? '', phone: form.get('phone') ?? '', ...locationOf(form) })
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '')
    return { error: field === 'phone' ? 'invalid_phone' : LOCATION_FIELDS.has(field) ? 'invalid_location' : 'invalid_name', field }
  }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'forbidden' }
  const { error } = await supabase.from('profiles').update({ ...parsed.data, location_updated_at: new Date().toISOString() }).eq('id', user.id)
  if (error) return { error: 'generic' }
  // Keep the auth metadata in step (the header and older screens read the name from there).
  await supabase.auth.updateUser({ data: { full_name: parsed.data.full_name, phone: parsed.data.phone } }).catch(() => null)
  return { ok: true }
}
