'use client'
import { startTransition, useActionState, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, Banknote, Loader2, Lock, ShoppingBag, Store, Tag, X } from 'lucide-react'
import { placeOrder, quoteCart, type CheckoutState } from '@/app/actions/store'
import { linePayload, useCart } from '@/components/cart/cart-context'
import { useLocale } from '@/components/providers/locale'
import { ProductMedia } from '@/components/product/product-media'
import { errorMessage, fmt, plural } from '@/lib/i18n'
import { formatMoney } from '@/lib/format'
import { href, pick } from '@/lib/i18n/config'
import type { PaymentMethod } from '@/lib/payments'
import type { OrderType, Quote, StoreSettings, Zone } from '@/lib/types'
import { loadCheckoutDraft, saveCheckoutDraft, type CheckoutDraft } from './draft'

function newRequestId() {
  const c: Crypto = globalThis.crypto
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  // randomUUID is unavailable outside secure contexts (plain-http previews)
  const b = c.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function CheckoutForm({ orderTypes, zones, methods, orders, userEmail, profile }: {
  orderTypes: OrderType[]; zones: Zone[]; methods: PaymentMethod[]; orders: StoreSettings['orders'] | null; userEmail: string | null
  profile?: { name: string; phone: string }
}) {
  const { locale, dict, currency } = useLocale()
  const { items, ready } = useCart()
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, null)
  // One id per checkout attempt: a double click or a retried request cannot create two orders.
  const [requestId] = useState(newRequestId)
  // Every field is controlled and mirrored to sessionStorage: a server error or a trip back to the
  // shop never empties the form. (The form renders only after hydration, so reading storage here is safe.)
  const [draft, setDraft] = useState<CheckoutDraft>(() => {
    const saved = typeof window === 'undefined' ? {} : loadCheckoutDraft()
    return {
      name: saved.name || profile?.name || '', phone: saved.phone || profile?.phone || '', email: saved.email || userEmail || '',
      orderType: orderTypes.some((t) => t.key === saved.orderType) ? saved.orderType! : orderTypes[0]?.key ?? '',
      zoneId: zones.some((z) => z.id === saved.zoneId) ? saved.zoneId! : '',
      area: saved.area ?? '', line1: saved.line1 ?? '', directions: saved.directions ?? '', notes: saved.notes ?? '',
      payment: methods.includes(saved.payment as PaymentMethod) ? saved.payment! : methods[0] ?? '', code: saved.code ?? '',
    }
  })
  useEffect(() => { saveCheckoutDraft(draft) }, [draft])
  const set = <K extends keyof CheckoutDraft>(k: K, v: CheckoutDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const bind = (k: keyof CheckoutDraft) => ({
    value: draft[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value),
  })
  const { orderType, zoneId, code, phone } = draft
  const [codeInput, setCodeInput] = useState(draft.code)
  const [result, setResult] = useState<{ for: object; quote: Quote | null; error: string | null } | null>(null)
  const errorRef = useRef<HTMLDivElement>(null)

  const type = orderTypes.find((t) => t.key === orderType)
  const needsAddress = !!type?.needs_address
  const zoneRequired = needsAddress && zones.length > 0
  const payload = useMemo(() => items.map(linePayload), [items])

  // Authoritative totals from the server for the exact checkout inputs. The phone only matters
  // for per-customer discount limits, so it joins the request once a code is applied; a failed
  // placement (`state`) also re-quotes, since stock or prices may have moved.
  const quotePhone = code && phone.length >= 6 ? phone : ''
  const request = useMemo(() => ({ items: payload, orderType, zoneId, code, phone: quotePhone, after: state }), [payload, orderType, zoneId, code, quotePhone, state])
  useEffect(() => {
    if (!ready || request.items.length === 0) return
    let live = true
    const t = window.setTimeout(async () => {
      const res = await quoteCart({
        items: request.items, order_type: request.orderType || undefined, zone_id: request.zoneId || null,
        discount_code: request.code || undefined, phone: request.phone || undefined,
      }).catch(() => ({ ok: false as const, error: 'generic' }))
      if (live) setResult(res.ok ? { for: request, quote: res.quote, error: null } : { for: request, quote: null, error: res.error })
    }, 200)
    return () => { live = false; window.clearTimeout(t) }
  }, [ready, request])
  const quote = result?.quote ?? null
  const quoteError = result?.error ?? null
  const quoting = ready && payload.length > 0 && result?.for !== request

  useEffect(() => { if (state?.error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [state])

  if (!ready) return <div className="skeleton h-96 rounded-[var(--radius-xl)]" aria-busy="true" />
  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted"><ShoppingBag size={26} aria-hidden /></span>
        <h2 className="mt-5 font-display text-2xl">{dict.cart.empty}</h2>
        <Link href={href(locale, '/shop')} className="btn btn-primary mt-6">{dict.actions.shopNow}</Link>
      </div>
    )
  }

  const lineErrors = quote?.lines.some((l) => !l.ok)
  const paused = quote ? !quote.accepting : orders?.accepting === false
  const pausedMsg = (locale === 'ar' ? orders?.paused_message_ar : orders?.paused_message_en) || dict.checkout.paused
  const canPlace = !!quote && quote.can_checkout && !lineErrors && !paused && methods.length > 0 && !quoting && !pending
    && (!zoneRequired || !!zoneId) && !!orderType
  const fee = quote?.fee ?? 0
  const err = state?.error
  const minOrder = quote?.fulfilment.min_order ?? 0
  const belowMin = !!quote?.below_min_order && minOrder > 0
  // Why the confirm button is off, said next to it rather than left for the customer to guess.
  const why = paused || methods.length === 0 || !orderType ? null
    : quoting || !quote ? dict.checkout.whyChecking
    : lineErrors ? dict.checkout.whyLines
    : zoneRequired && !zoneId ? dict.checkout.whyZone
    : belowMin ? dict.checkout.whyMin
    : null

  // Submitting through a transition, not the form's action prop, keeps React from resetting the
  // form when the server answers with an error.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canPlace) return
    const data = new FormData(e.currentTarget)
    startTransition(() => action(data))
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[1fr_420px] lg:gap-14">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="client_request_id" value={requestId} />
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <input type="hidden" name="discount_code" value={code} />

      <div className="space-y-12">
        {(err || paused) && (
          <div ref={errorRef} role="alert" className="flex items-start gap-3 rounded-[var(--radius-lg)] bg-danger-soft p-4 text-danger">
            <AlertCircle size={20} className="mt-0.5 shrink-0" aria-hidden />
            <p>{paused ? pausedMsg : errorMessage(dict, err)}</p>
          </div>
        )}

        <Section n={1} title={dict.checkout.contact}>
          <p className="mb-5 text-sm text-muted">{userEmail ? fmt(dict.checkout.signedInAs, { email: userEmail }) : dict.checkout.guest}
            {profile?.name || profile?.phone ? ` · ${dict.checkout.profileHint}` : ''}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={dict.checkout.name} error={state?.field === 'name' ? errorMessage(dict, err) : undefined}>
              {(p) => <input {...p} name="name" required maxLength={100} autoComplete="name" {...bind('name')} className="input" />}
            </Field>
            <Field label={dict.checkout.phone} hint={dict.checkout.phoneHint} error={state?.field === 'phone' || err === 'invalid_phone' ? errorMessage(dict, 'invalid_phone') : undefined}>
              {(p) => <input {...p} name="phone" type="tel" inputMode="tel" required minLength={6} maxLength={40} autoComplete="tel" dir="ltr" placeholder="07X XXX XXXX"
                className="input num text-start rtl:text-end" {...bind('phone')} />}
            </Field>
            <Field label={dict.checkout.email} className="sm:col-span-2" error={state?.field === 'email' ? errorMessage(dict, 'invalid_email') : undefined}>
              {(p) => <input {...p} name="email" type="email" maxLength={254} autoComplete="email" dir="ltr" {...bind('email')} className="input text-start rtl:text-end" />}
            </Field>
          </div>
        </Section>

        <Section n={2} title={dict.checkout.fulfilment}>
          {orderTypes.length > 1 ? (
            <fieldset className="mb-6">
              <legend className="label mb-3">{dict.checkout.orderType}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {orderTypes.map((t) => (
                  <label key={t.key} className="cursor-pointer">
                    <input type="radio" name="order_type" value={t.key} checked={orderType === t.key} onChange={() => set('orderType', t.key)} className="peer sr-only" />
                    <span className="flex h-full items-center justify-between rounded-[var(--radius-md)] border border-line-strong p-4 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--focus)]">
                      <span className="font-semibold">{pick(t, 'name', locale)}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : <input type="hidden" name="order_type" value={orderType} />}

          {orderTypes.length === 0 && <p className="text-danger">{dict.errors.order_type_unavailable}</p>}

          {type && !needsAddress && (
            <p className="flex items-start gap-3 rounded-[var(--radius-md)] bg-brand-soft p-4 text-sm">
              <Store size={18} aria-hidden className="mt-0.5 shrink-0 text-brand" />
              <span><span className="block font-semibold">{pick(type, 'name', locale)}</span>{dict.checkout.pickupNote}</span>
            </p>
          )}

          {needsAddress && (
            <div className="grid gap-5 sm:grid-cols-2">
              {zones.length > 0 ? (
                <Field label={dict.checkout.zone} className="sm:col-span-2" error={err === 'zone_required' || err === 'invalid_zone' || err === 'below_min_order' ? errorMessage(dict, err) : undefined}>
                  {(p) => (
                    <select {...p} name="zone_id" required value={zoneId} onChange={(e) => set('zoneId', e.target.value)} className="input">
                      <option value="" disabled>{dict.checkout.zonePlaceholder}</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {pick(z, 'name', locale)} — {z.fee > 0 ? formatMoney(z.fee, locale, currency) : dict.checkout.free}
                          {z.min_order > 0 ? ` · ${fmt(dict.checkout.minShort, { amount: formatMoney(z.min_order, locale, currency) })}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : <p className="text-sm text-muted sm:col-span-2">{dict.checkout.noZones}</p>}
              <Field label={dict.checkout.area}>
                {(p) => <input {...p} name="area" maxLength={120} autoComplete="address-level3" {...bind('area')} className="input" />}
              </Field>
              <Field label={dict.checkout.address} error={err === 'address_required' ? errorMessage(dict, err) : undefined}>
                {(p) => <input {...p} name="line1" required maxLength={300} autoComplete="street-address" {...bind('line1')} className="input" />}
              </Field>
              <Field label={dict.checkout.directions} hint={dict.checkout.directionsHint} className="sm:col-span-2">
                {(p) => <input {...p} name="directions" maxLength={300} {...bind('directions')} className="input" />}
              </Field>
            </div>
          )}
          <Field label={dict.checkout.notes} className="mt-5">
            {(p) => <textarea {...p} name="notes" maxLength={500} rows={3} {...bind('notes')} className="input min-h-24 py-3" />}
          </Field>
        </Section>

        <Section n={3} title={dict.checkout.payment}>
          {methods.length === 0 ? <p className="text-danger">{dict.errors.payment_method_unavailable}</p> : (
            <fieldset className="grid gap-3">
              <legend className="sr-only">{dict.checkout.payment}</legend>
              {methods.map((m) => (
                <label key={m} className="cursor-pointer">
                  <input type="radio" name="payment_method" value={m} checked={draft.payment === m} onChange={() => set('payment', m)} className="peer sr-only" />
                  <span className="flex items-center gap-4 rounded-[var(--radius-md)] border border-line-strong p-4 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--focus)]">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-surface text-brand"><Banknote size={20} aria-hidden /></span>
                    <span><span className="block font-semibold">{dict.checkout.cash}</span><span className="text-sm text-muted">{dict.checkout.cashHint}</span></span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
        </Section>
      </div>

      <aside className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
        <div className="card space-y-5 p-6">
          <h2 className="font-display text-xl">{dict.checkout.summary}</h2>
          <ul className="max-h-[300px] space-y-3 overflow-y-auto pe-1">
            {items.map((item, idx) => {
              const line = quote?.lines.find((l) => l.index === idx)
              const name = pick(item, 'name', locale)
              return (
                <li key={item.key} className="flex items-center gap-3">
                  <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
                    <ProductMedia image={item.image_path} visual={item.visual} alt="" sizes="48px" variant="thumb" />
                    <span className="num absolute -end-0 -top-0 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[0.7rem] text-bg">{item.quantity}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{name}</span>
                    {!!(item.variant_name_en || line?.options?.length) && <span className="block truncate text-xs text-muted">{[pick(item, 'variant_name', locale), ...(line?.options ?? []).map((o) => pick(o, 'name', locale))].filter(Boolean).join(' · ')}</span>}
                    {line && !line.ok && <span className="block text-xs text-danger">{line.error === 'out_of_stock' && line.available != null ? fmt(dict.cart.available, { n: line.available }) : errorMessage(dict, line.error)}</span>}
                  </span>
                  <span className="num text-sm font-semibold">{line?.ok ? formatMoney(line.line_total, locale, currency) : '—'}</span>
                </li>
              )
            })}
          </ul>
          {lineErrors && (
            <p className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger" role="alert">
              {dict.cart.changed} <Link href={href(locale, '/cart')} className="font-semibold underline">{dict.checkout.backToCart}</Link>
            </p>
          )}

          <div className="flex gap-2 border-t border-line pt-5">
            <label className="relative flex-1">
              <span className="sr-only">{dict.checkout.discountCode}</span>
              <Tag size={16} aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder={dict.checkout.discountCode}
                className="input num !min-h-11 !ps-10 uppercase" maxLength={40} autoComplete="off"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); set('code', codeInput.trim()) } }} />
            </label>
            {code ? (
              <button type="button" className="btn btn-secondary btn-sm !min-h-11" onClick={() => { set('code', ''); setCodeInput('') }} aria-label={dict.actions.clear}><X size={16} aria-hidden /></button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm !min-h-11" onClick={() => set('code', codeInput.trim())} disabled={!codeInput.trim()}>{dict.actions.apply}</button>
            )}
          </div>
          {code && quote?.discount.error && <p className="-mt-2 text-sm text-danger" role="alert">{errorMessage(dict, quote.discount.error)}</p>}

          <dl className="space-y-2.5 border-t border-line pt-5 text-[0.95rem]">
            <Row label={dict.cart.subtotal} value={quote ? formatMoney(quote.subtotal, locale, currency) : '…'} />
            {quote && quote.discount.amount > 0 && <Row label={`${dict.cart.discount} (${quote.discount.code})`} value={`− ${formatMoney(quote.discount.amount, locale, currency)}`} tone="text-success" />}
            {needsAddress && (
              <Row label={dict.checkout.fee} value={!quote ? '…' : zoneRequired && !zoneId ? dict.checkout.zonePlaceholder : fee > 0 ? formatMoney(fee, locale, currency) : dict.checkout.free} muted={zoneRequired && !zoneId} />
            )}
            {quote && quote.tax.rate > 0 && quote.tax.amount > 0 && (
              <Row label={quote.tax.inclusive ? dict.checkout.taxIncluded : dict.checkout.tax} value={formatMoney(quote.tax.amount, locale, currency)} muted />
            )}
            <div className="flex items-baseline justify-between border-t border-line pt-4">
              <dt className="font-semibold">{dict.cart.total}</dt>
              <dd className="num text-2xl font-semibold">{quote ? formatMoney(quote.total, locale, currency) : '…'}</dd>
            </div>
          </dl>

          {belowMin && quote ? (
            <div role="status" className="rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft p-4">
              <p className="font-semibold text-ink">{fmt(dict.cart.minLeft, {
                amount: formatMoney(Math.max(0, minOrder - quote.subtotal), locale, currency), min: formatMoney(minOrder, locale, currency),
              })}</p>
              <Link href={href(locale, '/shop')} className="btn btn-secondary btn-sm mt-3">{dict.cart.keepShopping}</Link>
            </div>
          ) : quote?.fulfilment.free_delivery_over && fee > 0 ? (
            <p className="text-sm text-muted">{fmt(dict.cart.freeOver, { amount: formatMoney(quote.fulfilment.free_delivery_over, locale, currency) })}</p>
          ) : null}
          {quote?.fulfilment.estimated_minutes ? <p className="text-sm text-muted">{plural(locale, dict.checkout.minutes, quote.fulfilment.estimated_minutes)}</p> : null}
          {quoteError && <p className="text-sm text-danger" role="alert">{errorMessage(dict, quoteError)}</p>}

          <button type="submit" disabled={!canPlace} className="btn btn-primary btn-lg w-full disabled:opacity-50">
            {pending ? <Loader2 size={19} className="animate-spin" aria-hidden /> : <Lock size={17} aria-hidden />}
            {pending ? dict.checkout.placing : dict.checkout.place}
          </button>
          {why && !pending && <p className="text-center text-sm font-medium text-warning" aria-live="polite">{why}</p>}
          <p className="text-center text-xs text-muted">{dict.checkout.terms}</p>
        </div>
        <Link href={href(locale, '/cart')} className="btn btn-ghost mt-3 w-full">
          <ArrowLeft size={16} aria-hidden className="rtl:rotate-180" /> {dict.checkout.backToCart}
        </Link>
      </aside>
    </form>
  )
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="mb-6 flex items-center gap-3 font-display text-2xl">
        <span className="num grid h-8 w-8 place-items-center rounded-full bg-ink text-sm text-bg">{n}</span>{title}
      </h2>
      {children}
    </section>
  )
}

function Field({ label, hint, error, className = '', children }: {
  label: string; hint?: string; error?: string; className?: string
  children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => React.ReactNode
}) {
  const id = useId()
  const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="label mb-2 block">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {hint && !error && <p id={`${id}-h`} className="hint mt-1.5">{hint}</p>}
      {error && <p id={`${id}-e`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  )
}

function Row({ label, value, tone, muted }: { label: string; value: string; tone?: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-soft">{label}</dt>
      <dd className={`num ${tone ?? ''} ${muted ? 'text-sm text-muted' : ''}`}>{value}</dd>
    </div>
  )
}
