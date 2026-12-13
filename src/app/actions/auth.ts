'use server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured, SITE_URL } from '@/lib/env'
import { safeNext } from '@/lib/safe-next'
import { isLocale } from '@/lib/i18n/config'
import { looksLikePhone } from '@/lib/format'
import { GOVERNORATES } from '@/lib/jordan'
import { clientIp, hitLimit, isBlocked, logSecurityEvent } from '@/lib/security'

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
/** New passwords (sign-up, reset): at least 10 characters, with a letter and a digit. Supabase stores only a bcrypt hash. */
const newPassword = z.string().min(10).max(72).refine((p) => /\p{L}/u.test(p) && /\d/.test(p))

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const parsed = creds.safeParse({ email: form.get('email'), password: form.get('password') })
  const email = String(form.get('email') ?? '')
  if (!parsed.success) return { error: 'invalid', email }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable', email }
  // Brute-force guard: only failed attempts count, per visitor address and per account.
  const ip = await clientIp()
  if (await isBlocked('login_ip', ip) || await isBlocked('login_email', parsed.data.email)) {
    await logSecurityEvent('login_blocked', { severity: 'high', email: parsed.data.email })
    return { error: 'rate_limited', email }
  }
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) {
    // The visitor sees one message; the log keeps the reason (no password) for support and monitoring.
    console.warn('sign-in failed:', error.status, error.code)
    if (error.code !== 'email_not_confirmed') {
      await Promise.all([hitLimit('login_ip', ip), hitLimit('login_email', parsed.data.email)])
      await logSecurityEvent('login_failed', { email: parsed.data.email, detail: { code: error.code ?? String(error.status) } })
    }
    return { error: error.status === 429 ? 'rate_limited' : error.code === 'email_not_confirmed' ? 'not_confirmed' : 'invalid', email }
  }
  redirect(safeNext(form.get('next'), `/${locale}/account`))
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const email = String(form.get('email') ?? '')
  const parsed = creds.extend({
    password: newPassword,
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
  if (await hitLimit('signup_ip', await clientIp())) {
    await logSecurityEvent('signup_blocked', { email: parsed.data.email })
    return { error: 'rate_limited', email }
  }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email, password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, phone: parsed.data.phone, governorate: parsed.data.governorate, area: parsed.data.area, street: parsed.data.street },
      // Confirmation link → /api/auth/callback, which turns the one-time code into a session.
      emailRedirectTo: `${SITE_URL}/api/auth/callback?locale=${locale}&next=${encodeURIComponent(safeNext(form.get('next'), `/${locale}/account`))}`,
    },
  })
  if (error) {
    console.warn('sign-up failed:', error.status, error.code)
    return { error: error.status === 429 ? 'rate_limited' : error.code === 'email_address_invalid' ? 'email_rejected' : 'signup_failed', email }
  }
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

export type ResetState = { error?: string; sent?: boolean; email?: string } | null

/**
 * "Forgot password": Supabase emails a one-time link → /api/auth/callback (code → session) → /reset-password.
 * The answer is the same whether or not the email has an account, so the form can't be used to find customers.
 */
export async function requestPasswordReset(_prev: ResetState, form: FormData): Promise<ResetState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const email = String(form.get('email') ?? '').trim()
  const parsed = creds.shape.email.safeParse(email)
  if (!parsed.success) return { error: 'invalid_email', email }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable', email }
  const [ipOver, emailOver] = await Promise.all([hitLimit('reset_ip', await clientIp()), hitLimit('reset_email', parsed.data)])
  if (ipOver || emailOver) {
    await logSecurityEvent('reset_blocked', { email: parsed.data })
    // Same answer as a normal request (the form must not reveal anything), but no email is sent.
    return ipOver ? { error: 'rate_limited', email } : { sent: true, email }
  }
  await logSecurityEvent('reset_requested', { severity: 'info', email: parsed.data })
  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${SITE_URL}/api/auth/callback?locale=${locale}&next=${encodeURIComponent(`/${locale}/reset-password`)}`,
  })
  if (error?.status === 429) return { error: 'rate_limited', email }
  return { sent: true, email }
}

/** Sets a new password for the session the reset link opened, then continues to the account page. */
export async function updatePassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const locale = isLocale(String(form.get('locale'))) ? String(form.get('locale')) : 'ar'
  const password = String(form.get('password') ?? '')
  if (!newPassword.safeParse(password).success) return { error: 'password' }
  if (password !== String(form.get('confirm') ?? '')) return { error: 'mismatch' }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'expired' }
  if (await hitLimit('password_user', user.id)) return { error: 'rate_limited' }
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: error.code === 'same_password' ? 'same' : error.code === 'weak_password' ? 'password' : error.status === 429 ? 'rate_limited' : 'generic' }
  // Whoever else had a session (another device, someone who knew the old password) is signed out.
  await supabase.auth.signOut({ scope: 'others' }).catch(() => null)
  await logSecurityEvent('password_changed', { severity: 'info', userId: user.id, email: user.email })
  redirect(`/${locale}/account?password=changed`)
}
