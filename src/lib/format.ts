import type { Locale } from '@/lib/i18n/config'

export type CurrencySettings = { code: string; decimals: number; symbol_en: string; symbol_ar: string }
export const DEFAULT_CURRENCY: CurrencySettings = { code: 'JOD', decimals: 3, symbol_en: 'JD', symbol_ar: 'د.أ' }
export const TIMEZONE = 'Asia/Amman'

/**
 * Calendar date (YYYY-MM-DD) in the business timezone, shifted by whole days.
 * The database groups orders by Amman days, so "today" must not be the UTC date
 * (they differ between 00:00 and 03:00 local time).
 */
export function businessDate(offsetDays = 0, now: Date = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  return offsetDays ? addDays(today, offsetDays) : today
}

/** Pure calendar arithmetic on a YYYY-MM-DD date. */
export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10)
}

/** Whole days from today (business timezone) until a YYYY-MM-DD date; negative when past. */
export function daysUntil(date: string, now: Date = new Date()) {
  return Math.round((Date.parse(`${date.slice(0, 10)}T00:00:00Z`) - Date.parse(`${businessDate(0, now)}T00:00:00Z`)) / 864e5)
}

// Latin digits in both languages: prices, phone numbers and references stay unambiguous.
const intlLocale = (l: Locale) => (l === 'ar' ? 'ar-JO-u-nu-latn' : 'en-JO')

export function formatNumber(n: number, locale: Locale, decimals = 0) {
  return new Intl.NumberFormat(intlLocale(locale), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
}

/** Stock quantities: whole numbers stay whole, fractions keep up to 3 decimals (kg, L). */
export function formatQty(n: number | string | null | undefined, locale: Locale) {
  const v = typeof n === 'string' ? Number(n) : (n ?? 0)
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 3 }).format(Number.isFinite(v) ? v : 0)
}

/** 1.25 → "1.250 د.أ" (ar) / "JD 1.250" (en). Amounts are JOD with 3 decimals (fils). */
export function formatMoney(amount: number | string | null | undefined, locale: Locale, c: CurrencySettings = DEFAULT_CURRENCY) {
  const n = typeof amount === 'string' ? Number(amount) : (amount ?? 0)
  const value = formatNumber(Number.isFinite(n) ? n : 0, locale, c.decimals)
  return locale === 'ar' ? `${value} ${c.symbol_ar}` : `${c.symbol_en} ${value}`
}

export function formatDate(d: string | Date | null | undefined, locale: Locale, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  if (!d) return ''
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIMEZONE, ...opts }).format(new Date(d))
}

export function formatDateTime(d: string | Date | null | undefined, locale: Locale) {
  return formatDate(d, locale, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatTime(d: string | Date | null | undefined, locale: Locale) {
  return formatDate(d, locale, { timeStyle: 'short' })
}

/** "3 min ago" style label for dashboards. */
export function formatRelative(d: string | Date, locale: Locale, now = Date.now()) {
  const diff = (new Date(d).getTime() - now) / 1000
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  return rtf.format(Math.round(diff / 86400), 'day')
}

/**
 * Mirrors public.normalize_phone() in the database (country code 962, trunk prefix 0) so the form
 * gives the same answer as the server: 0791234567, 00962…, +962 79 123 4567, ٠٧٩… → +962791234567.
 * The database remains the authority; this is only for instant feedback.
 */
export function normalizePhone(input: string, cc = '962', trunk = '0'): string | null {
  let s = input.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  s = s.replace(/[^0-9+]/g, '')
  if (!s) return null
  if (s.startsWith('00')) s = '+' + s.slice(2)
  else if (!s.startsWith('+')) {
    if (s.startsWith(cc) && s.length >= cc.length + 8) s = '+' + s
    else if (trunk && s.startsWith(trunk)) s = '+' + cc + s.slice(trunk.length)
    else s = '+' + cc + s
  }
  if (trunk && s.startsWith('+' + cc + trunk)) s = '+' + cc + s.slice(cc.length + trunk.length + 1)
  return /^\+[1-9][0-9]{7,14}$/.test(s) ? s : null
}

/** Display form: +962 79 123 4567 */
export function displayPhone(p: string | null | undefined) {
  if (!p) return ''
  const m = /^\+962(\d{2})(\d{3})(\d{4})$/.exec(intlPhone(p))
  return m ? `+962 ${m[1]} ${m[2]} ${m[3]}` : p
}

/** International form of a Jordanian number: 0790999279 / 962790999279 / +962 79 099 9279 → +962790999279. */
export function intlPhone(p: string): string {
  const digits = p.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return `+${digits.slice(1).replace(/\D/g, '')}`
  if (digits.startsWith('00')) return `+${digits.slice(2)}`
  if (digits.startsWith('962')) return `+${digits}`
  if (digits.startsWith('0')) return `+962${digits.slice(1)}`
  return digits
}

/** "250 غرام" / "1.5 كيلو" — the same wording the order snapshot uses (internal.weight_label). */
export function weightLabel(grams: number, locale: 'ar' | 'en'): string {
  if (grams % 1000 === 0 || grams > 1000) {
    const kg = String(Number((grams / 1000).toFixed(3)))
    return locale === 'ar' ? `${kg} كيلو` : `${kg} kg`
  }
  return locale === 'ar' ? `${grams} غرام` : `${grams} g`
}

/** Price of a weighed portion, rounded like the server (3 decimals for JOD). */
export const weightPrice = (perKg: number, grams: number) => Math.round(perKg * grams) / 1000

/** A plausible mobile number: 9–15 digits once spaces and symbols are dropped (Arabic digits allowed). */
export function looksLikePhone(p: string | null | undefined): boolean {
  if (!p) return false
  const ascii = p.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
  const n = ascii.replace(/\D/g, '').length
  return n >= 9 && n <= 15
}

/** Opens the phone app with the number filled in. */
export const telHref = (p: string) => `tel:${intlPhone(p)}`
/** Opens a WhatsApp chat (app on phones, web on computers). */
export const whatsappHref = (p: string) => `https://wa.me/${intlPhone(p).replace(/\D/g, '')}`

/** Tracking parameters that share sheets add to a link (utm_*, Instagram's igsh/hvrq…), dropped before showing it. */
const TRACKING_PARAM = /^(utm_\w+|igsh|igshid|hvrq|fbclid|gclid|si|ref_src)$/i
export function cleanLink(url: string): string {
  try {
    const u = new URL(url)
    for (const k of [...u.searchParams.keys()]) if (TRACKING_PARAM.test(k)) u.searchParams.delete(k)
    return u.toString()
  } catch {
    return url
  }
}
