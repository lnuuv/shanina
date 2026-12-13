import type { Locale } from '@/lib/i18n/config'
import type { StoreSettings } from '@/lib/types'

/**
 * Where the business is, for the About map and the footer. Everything comes from the values saved in
 * Admin → Settings → Contact; the constants below are only the starting point (the company's Google Maps link)
 * used for any field the business has not filled in yet, so the map is never missing.
 */
const DEFAULTS = {
  url: 'https://maps.app.goo.gl/WdHwRDGYVAdhZ8GN7',
  name: 'Marj Al-Hamam Dairy',
  lat: 31.9752645,
  lng: 35.9507701,
  address_en: 'Al-Simmah Bin Abdullah Street, Raghdan, Marka, Amman, Jordan',
  address_ar: 'شارع السماح بن عبد الله، رغدان، ماركا، عمّان، الأردن',
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export type MapLocation = { url: string; name: string; address: string; lat: number; lng: number }

export function mapLocation(contact: StoreSettings['contact'] | undefined, locale: Locale): MapLocation {
  const saved = text(contact?.map_url)
  const lat = num(contact?.map_lat), lng = num(contact?.map_lng)
  const own = locale === 'ar' ? 'address_ar' : 'address_en'
  const other = locale === 'ar' ? 'address_en' : 'address_ar'
  return {
    // only http(s) links are accepted so a saved value can never become a script URL
    url: saved && /^https?:\/\//i.test(saved) ? saved : DEFAULTS.url,
    name: text(contact?.map_name) ?? DEFAULTS.name,
    address: text(contact?.[own]) ?? text(contact?.[other]) ?? DEFAULTS[own],
    lat: lat ?? DEFAULTS.lat,
    lng: lng ?? DEFAULTS.lng,
  }
}
