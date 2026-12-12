import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isSupabaseConfigured, SITE_URL } from '@/lib/env'
import { isLocale } from '@/lib/i18n/config'
import { safeNext } from '@/lib/safe-next'

/**
 * Landing for Supabase email links (sign-up confirmation, PKCE flow): exchanges the one-time
 * code for a session cookie, then continues to a same-site path. Lives under /api so the locale
 * proxy does not rewrite it. Add `${SITE_URL}/api/auth/callback**` to Auth → Redirect URLs.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const raw = params.get('locale') ?? ''
  const locale = isLocale(raw) ? raw : 'ar'
  const next = safeNext(params.get('next'), `/${locale}/account`)
  const code = params.get('code')
  if (code && isSupabaseConfigured()) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, SITE_URL))
  }
  // Expired or reused link, or opened in another browser (no PKCE verifier): sign in normally.
  return NextResponse.redirect(new URL(`/${locale}/login?next=${encodeURIComponent(next)}`, SITE_URL))
}
