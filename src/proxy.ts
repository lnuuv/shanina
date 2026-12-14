import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { AUTH_COOKIE_OPTIONS } from '@/lib/env'

const LOCALES = ['ar', 'en']
const DEFAULT_LOCALE = 'ar'
const LOCALE_COOKIE = 'mad-locale'

/** The visitor's own choice (cookie) if they made one; otherwise always Arabic — the browser language is ignored. */
function preferredLocale(req: NextRequest) {
  const saved = req.cookies.get(LOCALE_COOKIE)?.value
  return saved && LOCALES.includes(saved) ? saved : DEFAULT_LOCALE
}

/**
 * 1. Every page lives under /ar or /en: unprefixed paths are redirected to the saved language, else Arabic.
 * 2. Signed-in areas (account, dashboard, checkout) refresh the Supabase session cookie.
 *    This is convenience only — authorization is enforced by the database (RLS + role checks).
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  const seg = pathname.split('/')[1]

  if (!LOCALES.includes(seg)) {
    const url = req.nextUrl.clone()
    url.pathname = `/${preferredLocale(req)}${pathname === '/' ? '' : pathname}`
    return NextResponse.redirect(url)
  }

  let res = NextResponse.next({ request: req })
  if (seg !== req.cookies.get(LOCALE_COOKIE)?.value) {
    res.cookies.set(LOCALE_COOKIE, seg, { path: '/', maxAge: 31536000, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  }

  const rest = pathname.slice(seg.length + 1)
  const needsSession = /^\/(admin|account|checkout|login|register|track|forgot-password|reset-password)(\/|$)/.test(rest)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!needsSession || !url || !key) return res

  const supabase = createServerClient(url, key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value))
        const keepLocale = res.cookies.get(LOCALE_COOKIE)
        res = NextResponse.next({ request: req })
        if (keepLocale) res.cookies.set(keepLocale)
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options))
      },
    },
  })
  const { data } = await supabase.auth.getUser()

  // Dashboard requires a signed-in user (role checks happen in the layout and in the database).
  if (/^\/admin(\/|$)/.test(rest) && !data.user) {
    const login = req.nextUrl.clone()
    login.pathname = `/${seg}/login`
    login.search = `?next=${encodeURIComponent(pathname)}`
    return NextResponse.redirect(login)
  }
  return res
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|brand|models|icon.png|apple-icon.png|favicon.ico|robots.txt|sitemap.xml|llms.txt|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|avif|svg|glb|gltf|hdr|woff2?)$).*)'],
}
