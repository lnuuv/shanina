'use client'
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
export const THEME_COOKIE = 'mad-theme'
type Ctx = { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }
const ThemeContext = createContext<Ctx | null>(null)

/** Runs before paint (inline in <head>): applies the saved theme, else the system preference. */
export const themeInitScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var t=m?m[1]:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t;}catch(e){}})();`

// The <html data-theme> attribute is the source of truth: the init script sets it before paint
// (cookie, else system preference) and setTheme writes it. React only reads it.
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
  const fallback = initial ?? 'light'
  const theme = useSyncExternalStore(subscribeTheme, () => readTheme() ?? fallback, () => fallback)

  const setTheme = useCallback((t: Theme) => {
    const root = document.documentElement
    root.classList.add('theme-transition')
    root.dataset.theme = t
    document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=31536000; samesite=lax`
    window.setTimeout(() => root.classList.remove('theme-transition'), 450)
  }, [])

  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme])
  return <ThemeContext.Provider value={{ theme, setTheme, toggle }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const v = useContext(ThemeContext)
  if (!v) throw new Error('useTheme outside ThemeProvider')
  return v
}
