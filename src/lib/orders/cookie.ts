import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

/**
 * Remembers the visitor's recent orders (reference + phone) in an httpOnly, signed cookie so the
 * confirmation page can show the order without asking for the phone again. The database still
 * requires reference AND phone (track_order); the cookie only saves the customer from retyping.
 */
const NAME = 'mad-orders'
type Entry = { r: string; p: string }

function secret() {
  const s = process.env.ORDER_COOKIE_SECRET
  return s && s.length >= 16 ? s : null
}
/** Whether this server can remember orders at all (the cookie needs ORDER_COOKIE_SECRET). */
export const canRememberOrders = () => secret() !== null

const sign = (data: string, key: string) => createHmac('sha256', key).update(data).digest('base64url')

export async function rememberOrder(reference: string, phone: string) {
  const key = secret()
  if (!key) return
  const list = [{ r: reference, p: phone }, ...(await readOrders()).filter((e) => e.r !== reference)].slice(0, 5)
  const data = Buffer.from(JSON.stringify(list)).toString('base64url')
  ;(await cookies()).set(NAME, `${data}.${sign(data, key)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  })
}

export async function readOrders(): Promise<Entry[]> {
  const key = secret()
  const raw = (await cookies()).get(NAME)?.value
  if (!key || !raw) return []
  const [data, mac] = raw.split('.')
  if (!data || !mac) return []
  const expected = Buffer.from(sign(data, key))
  const given = Buffer.from(mac)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return []
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString())
    return Array.isArray(parsed) ? parsed.filter((e) => typeof e?.r === 'string' && typeof e?.p === 'string') : []
  } catch {
    return []
  }
}

export async function phoneForOrder(reference: string) {
  return (await readOrders()).find((e) => e.r === reference)?.p ?? null
}
