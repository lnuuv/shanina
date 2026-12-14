import { describe, expect, it } from 'vitest'
import { legalFiller } from './fill'
import { privacyPolicy } from './privacy'
import { termsOfUse, TERMS_DRAFT } from './terms'

const none = { email: null, phone: null, whatsapp: null, address_en: null, address_ar: null, map_url: null }
const contact = { ...none, email: 'shop@example.com', phone: '+962790000000' }
const textOf = (o: unknown): string[] => typeof o === 'string' ? [o] : typeof o === 'object' && o !== null ? Object.values(o).flatMap(textOf) : []

describe('terms of use', () => {
  const [ar, en] = [termsOfUse('ar'), termsOfUse('en')]
  it('has the same sections, with the same number of points, in both languages', () => {
    const shape = (t: typeof ar) => t.sections.map((s) => [s.id, s.body?.length ?? 0, s.list?.length ?? 0])
    expect(shape(ar)).toEqual(shape(en))
  })
  it('lists the undecided points only while it is a draft', () => expect(ar.sections.some((s) => s.id === 'pending')).toBe(TERMS_DRAFT))
})

describe('legalFiller', () => {
  it('leaves no placeholder behind in any legal text', () => {
    for (const l of ['ar', 'en'] as const) for (const t of [...textOf(termsOfUse(l)), ...textOf(privacyPolicy(l))]) expect(legalFiller({ contact }, l)(t)).not.toMatch(/\{\w+\}/)
  })
  it('names the contact details the store has entered, or the contact page', () => {
    expect(legalFiller({ contact }, 'en')('{contact}')).toMatch(/shop@example\.com.* or .*962/)
    expect(legalFiller({ contact: { ...none, email: contact.email } }, 'ar')('{contact}')).toBe('\u2066shop@example.com\u2069')
    expect(legalFiller(undefined, 'ar')('{contact}')).toBe('صفحة «تواصل معنا»')
  })
})
