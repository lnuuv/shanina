import { describe, expect, it } from 'vitest'
import { safeNext } from './safe-next'

describe('safeNext (post-login / post-confirmation redirect)', () => {
  const fb = '/ar/account'
  it.each([
    ['/en/checkout', '/en/checkout'],
    ['/en/order/MAD-123?x=1#top', '/en/order/MAD-123?x=1#top'],
    ['/ar/admin/orders', '/ar/admin/orders'],
  ])('keeps same-site path %s', (input, out) => expect(safeNext(input, fb)).toBe(out))
  it.each([
    ['//evil.example'], ['/\\evil.example'], ['/\t/evil.example'], ['/\n/evil.example'],
    ['https://evil.example/x'], ['javascript:alert(1)'], ['evil.example'], [''], [null], [42],
  ])('rejects %j', (input) => expect(safeNext(input, fb)).toBe(fb))
})
