export const locales = ['ar', 'en'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'ar'

export const isLocale = (v: string | undefined | null): v is Locale => !!v && (locales as readonly string[]).includes(v)
export const dirOf = (l: Locale) => (l === 'ar' ? 'rtl' : 'ltr')
export const otherLocale = (l: Locale): Locale => (l === 'ar' ? 'en' : 'ar')

/** Picks the field for the current language with a fallback to the other one: pick(p, 'name', 'ar'). */
export function pick<T extends Record<string, unknown>>(obj: T | null | undefined, field: string, locale: Locale): string {
  if (!obj) return ''
  const a = obj[`${field}_${locale}`]
  const b = obj[`${field}_${otherLocale(locale)}`]
  return (typeof a === 'string' && a) || (typeof b === 'string' && b) || ''
}

/** Prefixes an internal path with the locale: href('ar', '/shop') → /ar/shop */
export const href = (l: Locale, path = '/') => `/${l}${path === '/' ? '' : path.startsWith('/') ? path : `/${path}`}`
