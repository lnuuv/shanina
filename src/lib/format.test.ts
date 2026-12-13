import { describe, expect, it } from 'vitest'
import { businessDate, daysUntil, displayPhone, formatMoney, looksLikePhone, normalizePhone, weightLabel, weightPrice, cleanLink } from './format'

describe('normalizePhone (mirrors public.normalize_phone)', () => {
  it.each([
    ['0791234567', '+962791234567'],
    ['00962791234567', '+962791234567'],
    ['+962 79 123 4567', '+962791234567'],
    ['+9620791234567', '+962791234567'],
    ['٠٧٩١٢٣٤٥٦٧', '+962791234567'],
    ['962791234567', '+962791234567'],
    ['12', null],
    ['', null],
  ])('%s → %s', (input, out) => expect(normalizePhone(input)).toBe(out))
  it('formats for display', () => expect(displayPhone('+962791234567')).toBe('+962 79 123 4567'))
})

describe('formatMoney', () => {
  it('uses 3 decimals and the Arabic symbol after the amount', () => expect(formatMoney(1.25, 'ar')).toBe('1.250 د.أ'))
  it('uses JD before the amount in English', () => expect(formatMoney('12.5', 'en')).toBe('JD 12.500'))
})

describe('businessDate (Asia/Amman, UTC+3)', () => {
  it('uses the Amman calendar day, not the UTC one', () => {
    // 22:30 UTC on 4 Dec is already 01:30 on 5 Dec in Amman.
    expect(businessDate(0, new Date('2026-12-04T22:30:00Z'))).toBe('2026-12-05')
    expect(businessDate(0, new Date('2026-12-04T20:59:00Z'))).toBe('2026-12-04')
  })
  it('shifts by whole calendar days across month and year ends', () => {
    expect(businessDate(-29, new Date('2026-12-04T10:00:00Z'))).toBe('2026-11-05')
    expect(businessDate(30, new Date('2026-12-04T10:00:00Z'))).toBe('2027-01-03')
  })
  it('daysUntil counts from the business day', () => {
    const now = new Date('2026-12-04T22:30:00Z') // 5 Dec in Amman
    expect(daysUntil('2026-12-05', now)).toBe(0)
    expect(daysUntil('2026-12-04', now)).toBe(-1)
    expect(daysUntil('2026-12-12', now)).toBe(7)
  })
})

describe('weightPrice (mirrors internal.price_item rounding)', () => {
  it.each([
    [5, 500, 2.5],
    [4, 250, 1],
    [4.75, 333, 1.582],
    [10, 1000, 10],
    [2.7, 50, 0.135],
  ])('%s JD/kg × %s g = %s', (perKg, g, out) => expect(weightPrice(perKg, g)).toBe(out))
})

describe('weightLabel', () => {
  it.each([
    [250, 'ar', '250 غرام'], [250, 'en', '250 g'],
    [1000, 'ar', '1 كيلو'], [1500, 'en', '1.5 kg'], [20000, 'en', '20 kg'],
  ] as const)('%s g (%s) → %s', (g, l, out) => expect(weightLabel(g, l)).toBe(out))
})

describe('looksLikePhone', () => {
  it.each([
    ['0791234567', true], ['+962 79 123 4567', true], ['٠٧٩١٢٣٤٥٦٧', true],
    ['12345', false], ['', false], [null, false], ['1234567890123456', false],
  ])('%s → %s', (p, ok) => expect(looksLikePhone(p)).toBe(ok))
})

describe('cleanLink', () => {
  it('drops share-sheet tracking parameters', () => {
    expect(cleanLink('https://www.instagram.com/shop.name?utm_source=ig_web_button_share_sheet&hvrq=ZDNl')).toBe('https://www.instagram.com/shop.name')
    expect(cleanLink('https://example.com/p?id=3&utm_medium=x')).toBe('https://example.com/p?id=3')
  })
  it('leaves other links alone', () => expect(cleanLink('not a url')).toBe('not a url'))
})
