import { displayPhone } from '@/lib/format'
import { brandName } from '@/lib/seo'
import type { Locale } from '@/lib/i18n/config'
import type { StoreSettings } from '@/lib/types'

/** Left-to-right isolates keep a number or address in order inside Arabic text. */
const isolate = (s: string) => `\u2066${s}\u2069`

/**
 * Fills {brand}, {address}, {email} and {phone} in a legal text from Settings → Contact.
 * {contact} is whichever of email and phone the store has entered, or the contact page while it has neither.
 */
export function legalFiller(s: StoreSettings | undefined, locale: Locale) {
  const c = s?.contact
  const ar = locale === 'ar'
  const email = c?.email ? isolate(c.email) : ''
  const phone = c?.phone ? isolate(displayPhone(c.phone)) : ''
  const values: Record<string, string> = {
    brand: brandName(s, locale),
    address: (ar ? c?.address_ar : c?.address_en) || (ar ? 'عمّان، الأردن' : 'Amman, Jordan'),
    email,
    phone,
    contact: [email, phone].filter(Boolean).join(ar ? ' أو ' : ' or ') || (ar ? 'صفحة «تواصل معنا»' : 'the “Contact” page'),
  }
  return (t: string) => t.replace(/\{(brand|address|email|phone|contact)\}/g, (_, k: string) => values[k])
}
