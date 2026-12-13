'use server'
import { redirect } from 'next/navigation'
import { revalidateTag } from 'next/cache'
import { CATALOG_TAG } from '@/lib/data/catalog'
import { z } from 'zod'
import { createServiceClient, isServiceConfigured } from '@/lib/supabase/service'
import { createClient, getUser } from '@/lib/supabase/server'
import { clientIp, dbErrorKey } from '@/lib/request'
import { rememberOrder } from '@/lib/orders/cookie'
import { hitLimit, logSecurityEvent } from '@/lib/security'
import { isLocale } from '@/lib/i18n/config'
import type { PublicOrder, Quote } from '@/lib/types'

const uuid = z.string().uuid()
const item = z.object({
  product_id: uuid,
  variant_id: uuid.nullable().optional(),
  option_ids: z.array(uuid).max(20).optional(),
  quantity: z.number().int().min(1).max(999),
  weight_grams: z.number().int().min(50).max(20000).nullable().optional(),
})
const quoteInput = z.object({
  items: z.array(item).min(1).max(60),
  order_type: z.string().max(40).optional(),
  zone_id: uuid.nullable().optional(),
  discount_code: z.string().max(40).optional(),
  phone: z.string().max(40).optional(),
})
export type QuoteInput = z.infer<typeof quoteInput>
export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: string }

/** Prices the cart on the server (database prices, live stock). The browser's prices are never used. */
export async function quoteCart(input: QuoteInput): Promise<QuoteResult> {
  const parsed = quoteInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid_items' }
  if (!isServiceConfigured()) return { ok: false, error: 'service_unavailable' }
  if (await hitLimit('quote_ip', await clientIp())) {
    await logSecurityEvent('quote_rate_limited')
    return { ok: false, error: 'rate_limited' }
  }
  const { phone, ...rest } = parsed.data
  const { data, error } = await createServiceClient().rpc('quote_order', {
    payload: { ...rest, customer: phone ? { phone } : undefined },
  })
  if (error) return { ok: false, error: dbErrorKey(error) }
  return { ok: true, quote: data as Quote }
}

const checkoutInput = z.object({
  locale: z.string(),
  client_request_id: uuid,
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(6).max(40),
  email: z.string().trim().max(254).optional().or(z.literal('')),
  order_type: z.string().max(40),
  zone_id: uuid.optional().or(z.literal('')),
  area: z.string().trim().max(120).optional(),
  line1: z.string().trim().max(300).optional(),
  directions: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(500).optional(),
  payment_method: z.enum(['cash', 'online']),
  discount_code: z.string().trim().max(40).optional(),
  items: z.string().max(20000),
})

export type CheckoutState = { error?: string; field?: string } | null

/** Places the order through public.place_order (atomic: pricing, FEFO stock, discount, payment row). */
export async function placeOrder(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const parsed = checkoutInput.safeParse(Object.fromEntries(form))
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? '')
    const map: Record<string, string> = { name: 'invalid_name', phone: 'invalid_phone', email: 'invalid_email' }
    return { error: map[field] ?? 'invalid_request', field }
  }
  const f = parsed.data
  const locale = isLocale(f.locale) ? f.locale : 'ar'
  let items: unknown
  try { items = JSON.parse(f.items) } catch { return { error: 'invalid_items' } }
  const itemsParsed = z.array(item).min(1).max(60).safeParse(items)
  if (!itemsParsed.success) return { error: 'invalid_items' }
  if (!isServiceConfigured()) return { error: 'service_unavailable' }

  // Orders are placed from an account only (the customer then follows them on /track).
  const user = await getUser().catch(() => null)
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/checkout`)}`)
  const payload = {
    client_request_id: f.client_request_id,
    customer: { name: f.name, phone: f.phone, email: f.email || null },
    order_type: f.order_type,
    zone_id: f.zone_id || null,
    address: { area: f.area || null, line1: f.line1 || null, directions: f.directions || null },
    notes: f.notes || null,
    payment_method: f.payment_method,
    discount_code: f.discount_code || null,
    items: itemsParsed.data,
  }
  const { data, error } = await createServiceClient().rpc('place_order', {
    payload, p_user_id: user.id, p_client_ip: await clientIp(),
  })
  if (error) {
    const key = dbErrorKey(error)
    if (key === 'rate_limited') await logSecurityEvent('order_rate_limited', { userId: user.id, email: user.email })
    return { error: key }
  }
  // Remember the name and phone for the next checkout, without overwriting what the customer saved.
  const sb = await createClient()
  await sb.from('profiles').update({ phone: f.phone }).eq('id', user.id).is('phone', null).then(() => null, () => null)
  await sb.from('profiles').update({ full_name: f.name }).eq('id', user.id).is('full_name', null).then(() => null, () => null)
  const ref = (data as { reference: string }).reference
  await rememberOrder(ref, f.phone)
  // Stock went down: refresh the cached catalog in the background (visitors keep seeing pages meanwhile).
  revalidateTag(CATALOG_TAG, 'max')
  redirect(`/${locale}/order/${encodeURIComponent(ref)}?placed=1`)
}

export type TrackState = { order?: PublicOrder; error?: string; reference?: string; phone?: string } | null

export async function trackOrder(_prev: TrackState, form: FormData): Promise<TrackState> {
  const reference = String(form.get('reference') ?? '').trim().toUpperCase().slice(0, 40)
  const phone = String(form.get('phone') ?? '').trim().slice(0, 40)
  if (!reference || !phone) return { error: 'not_found', reference, phone }
  if (!isServiceConfigured()) return { error: 'service_unavailable', reference, phone }
  const { data, error } = await createServiceClient().rpc('track_order', { p_reference: reference, p_phone: phone, p_client_ip: await clientIp() })
  if (error) {
    const key = dbErrorKey(error)
    if (key === 'rate_limited') await logSecurityEvent('track_rate_limited', { detail: { reference } })
    return { error: key, reference, phone }
  }
  if (!data) return { error: 'not_found', reference, phone }
  return { order: data as PublicOrder, reference, phone }
}

export type NewsletterState = { ok?: boolean; error?: string } | null
export async function subscribeNewsletter(_prev: NewsletterState, form: FormData): Promise<NewsletterState> {
  const email = z.string().trim().toLowerCase().email().max(254).safeParse(form.get('email'))
  const locale = String(form.get('locale') ?? 'ar')
  if (!email.success) return { error: 'invalid_email' }
  if (!isServiceConfigured()) return { error: 'service_unavailable' }
  const { error } = await createServiceClient().rpc('subscribe_newsletter', {
    p_email: email.data, p_locale: isLocale(locale) ? locale : 'ar', p_client_ip: await clientIp(),
  })
  if (error) {
    const key = dbErrorKey(error)
    if (key === 'rate_limited') await logSecurityEvent('newsletter_rate_limited')
    return { error: key }
  }
  return { ok: true }
}
