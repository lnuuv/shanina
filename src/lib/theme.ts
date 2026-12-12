// Shared by the server layout and the client theme provider (kept out of the 'use client' module
// so the server reads plain values).
export type Theme = 'light' | 'dark'
export const THEME_COOKIE = 'mad-theme'
export const DEFAULT_THEME: Theme = 'dark'
export const THEME_COLORS: Record<Theme, string> = { light: '#FBF8F1', dark: '#07130C' }

export const parseTheme = (v: string | null | undefined): Theme | null => (v === 'dark' || v === 'light' ? v : null)

/** Runs before paint: applies the saved theme, else the default (dark green) — the system preference is ignored. */
export const themeInitScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var t=m?m[1]:'${DEFAULT_THEME}';document.documentElement.dataset.theme=t;var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute('content',t==='dark'?'${THEME_COLORS.dark}':'${THEME_COLORS.light}');}catch(e){document.documentElement.dataset.theme='${DEFAULT_THEME}';}})();`
