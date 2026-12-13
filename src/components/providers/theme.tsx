'use client'
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import { DEFAULT_THEME, THEME_COLORS, THEME_COOKIE, parseTheme, type Theme } from '@/lib/theme'

export { DEFAULT_THEME, THEME_COOKIE, themeInitScript, type Theme } from '@/lib/theme'
type Ctx = { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }
const ThemeContext = createContext<Ctx | null>(null)

// The server never renders the theme (pages stay cacheable): the init script sets <html data-theme> from the
// cookie before first paint, and setTheme keeps it current. When React rebuilds <html> (switching language
// remounts the root layout, error pages replace the shell), the attribute is gone, so the provider puts it back.
function readTheme(): Theme | null {
  const t = document.documentElement.dataset.theme
  return t === 'light' || t === 'dark' ? t : null
}
function subscribeTheme(cb: () => void) {
  const observer = new MutationObserver(cb)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

export function ThemeProvider({ initial, children }: { initial: Theme | null; children: React.ReactNode }) {
  const fallback = initial ?? DEFAULT_THEME
  const theme = useSyncExternalStore(subscribeTheme, () => readTheme() ?? fallback, () => fallback)
  useLayoutEffect(() => {
    if (readTheme()) return
    const saved = parseTheme(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(light|dark)`))?.[1]) ?? fallback
    document.documentElement.dataset.theme = saved
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[saved])
  }, [fallback])

  const setTheme = useCallback((t: Theme) => {
    const root = document.documentElement
    root.classList.add('theme-transition')
    root.dataset.theme = t
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[t])
    document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=31536000; samesite=lax`
    window.setTimeout(() => root.classList.remove('theme-transition'), 450)
  }, [])

  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme])
  // a stable value: components using the theme redraw only when the theme itself changes
  const value = useMemo(() => ({ theme, setTheme, toggle }), [theme, setTheme, toggle])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const v = useContext(ThemeContext)
  if (!v) throw new Error('useTheme outside ThemeProvider')
  return v
}
