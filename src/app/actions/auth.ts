'use server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured, SITE_URL } from '@/lib/env'
import { safeNext } from '@/lib/safe-next'
import { isLocale } from '@/lib/i18n/config'

export type AuthState = { error?: string; info?: string; email?: string } | null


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
    phone: z.string().trim().max(40).optional(),
  }).safeParse({ email: form.get('email'), password: form.get('password'), full_name: form.get('full_name'), phone: form.get('phone') || undefined })
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '')
    return { error: field === 'password' ? 'password' : field === 'full_name' ? 'invalid_name' : 'invalid_email', email }
  }
  if (!isSupabaseConfigured()) return { error: 'service_unavailable', email }
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email, password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, phone: parsed.data.phone ?? null },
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
