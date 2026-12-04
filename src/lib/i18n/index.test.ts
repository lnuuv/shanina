import { describe, expect, it } from 'vitest'
import { ar } from './dictionaries/ar'
import { en } from './dictionaries/en'
import { errorMessage, fmt } from './index'

function keys(o: unknown, prefix = ''): string[] {
  if (typeof o !== 'object' || o === null) return [prefix]
  if (Array.isArray(o)) return o.flatMap((v, i) => keys(v, `${prefix}[${i}]`))
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

describe('dictionaries', () => {
  it('Arabic and English have exactly the same keys', () => expect(keys(ar).sort()).toEqual(keys(en).sort()))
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
