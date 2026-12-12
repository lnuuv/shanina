import { describe, expect, it } from 'vitest'
import { ar } from './dictionaries/ar'
import { en } from './dictionaries/en'
import { errorMessage, fmt, plural } from './index'

function keys(o: unknown, prefix = ''): string[] {
  if (typeof o !== 'object' || o === null) return [prefix]
  if (Array.isArray(o)) return o.flatMap((v, i) => keys(v, `${prefix}[${i}]`))
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

describe('dictionaries', () => {
  // Plural texts are the exception: Arabic has more count forms (zero/two/few/many) than English.
  const arOnlyForm = /\.(zero|two|few|many)$/
  it('Arabic and English have exactly the same keys', () => expect(keys(ar).filter((k) => !arOnlyForm.test(k)).sort()).toEqual(keys(en).sort()))
  it('no empty strings', () => {
    const empty = (o: unknown): boolean => typeof o === 'string' ? o.trim() === '' : typeof o === 'object' && o !== null && Object.values(o).some(empty)
    expect(empty(ar)).toBe(false)
    expect(empty(en)).toBe(false)
  })
  it('placeholders match between languages', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join()
    const flat = (o: unknown, p = ''): [string, string][] => typeof o === 'string' ? [[p, o]] : Object.entries(o as object).flatMap(([k, v]) => flat(v, `${p}.${k}`))
    const arMap = new Map(flat(ar))
    for (const [k, v] of flat(en)) expect(ph(arMap.get(k) ?? ''), k).toBe(ph(v))
  })
})

describe('fmt / errorMessage', () => {
  it('fills placeholders', () => expect(fmt('Only {n} left', { n: 3 })).toBe('Only 3 left'))
  it('maps database error keys', () => expect(errorMessage(en, 'out_of_stock')).toBe(en.errors.out_of_stock))
  it('falls back to a generic message', () => expect(errorMessage(ar, 'something_new')).toBe(ar.errors.generic))
})

describe('plural', () => {
  it('uses Arabic count forms', () => {
    expect(plural('ar', ar.shop.results, 1)).toBe('منتج واحد')
    expect(plural('ar', ar.shop.results, 2)).toBe('منتجان')
    expect(plural('ar', ar.shop.results, 6)).toBe('6 منتجات')
    expect(plural('ar', ar.shop.results, 11)).toBe('11 منتجًا')
    expect(plural('ar', ar.shop.results, 100)).toBe('100 منتج')
    expect(plural('ar', ar.cart.items, 3)).toBe('3 قطع')
  })
  it('uses English one/other', () => {
    expect(plural('en', en.shop.results, 1)).toBe('1 product')
    expect(plural('en', en.shop.results, 6)).toBe('6 products')
  })
})
