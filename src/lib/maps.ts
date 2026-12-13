import type { StoreSettings } from '@/lib/types'

/**
 * The link "Open in Google Maps" points to: the URL saved in Admin → Settings → Contact, else the saved
 * coordinates. Only http(s) links are accepted so a saved value can never become a script URL.
 */
export function googleMapsUrl(contact: StoreSettings['contact'] | undefined): string | null {
  const url = contact?.map_url?.trim()
  if (url && /^https?:\/\//i.test(url)) return url
  const lat = Number(contact?.map_lat), lng = Number(contact?.map_lng)
  if (contact?.map_lat != null && contact?.map_lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
  }
  return null
}
