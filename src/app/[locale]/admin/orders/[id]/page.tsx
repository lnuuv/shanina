import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, Phone, User } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, RpcError } from '@/lib/admin/rpc'
import { getStatuses } from '@/lib/admin/data'
import { DEFAULT_CURRENCY, displayPhone, formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Dl, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { ActionButton, AutoRefresh, PrintButton } from '@/components/admin/controls'
import { NoteForm, RefundButtons, ReturnForm, StatusChanger } from '@/components/admin/order-actions'

type Named = { key: string; name_en: string; name_ar: string }
type Detail = {
  order: {
    id: string; reference: string; status: string; is_demo: boolean; currency: string; subtotal: number; discount_total: number; fee_total: number
    tax_total: number; total: number; returned_total: number; created_at: string; delivered_at: string | null; cancelled_at: string | null
    cancel_reason: string | null; customer_name: string; customer_phone: string; customer_email: string | null; delivery_area: string | null
    delivery_address: string | null; delivery_directions: string | null; notes: string | null; scheduled_for: string | null; user_id: string | null
  }
  status: Named & { is_final: boolean; is_cancelled: boolean }
  order_type: Named & { needs_address: boolean }
  zone: { id: string; name_en: string; name_ar: string } | null
  discount_code: string | null
  customer: { id: string; full_name: string; phone: string; email: string | null; orders: number; has_account: boolean } | null
  items: { id: string; name_en: string; name_ar: string; variant_name_en: string | null; variant_name_ar: string | null; quantity: number; returned_quantity: number
    unit_price: number; line_total: number; options: { name_en?: string; name_ar?: string; price_delta?: number }[]; allocations: { quantity: number; lot_number: string; expiry_date: string | null }[] }[]
  payments: { id: string; amount: number; method: 'cash' | 'online'; status: string; paid_at: string | null; provider: string | null; failure_reason: string | null; transaction_ref: string | null }[]
  refunds: { id: string; amount: number; method: string; status: 'pending' | 'completed' | 'failed'; reason: string | null; reference: string | null; created_at: string; processed_at: string | null }[]
  returns: { id: string; reference: string; reason: string; notes: string | null; goods_value: number; is_full_return: boolean; created_at: string
    items: { name_en: string; name_ar: string; quantity: number; condition: string; restocked: number }[] | null }[]
  notes: { id: string; body: string; created_at: string; author: string | null }[]
  history: { from_status: string | null; status: string; note: string | null; changed_at: string; by: string | null }[]
  next_statuses: (Named & { is_final: boolean; is_cancelled: boolean })[]
  returnable: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function OrderDetailPage({ params }: PageProps<'/[locale]/admin/orders/[id]'>) {
  const { locale, id } = await params
  if (!isLocale(locale) || !UUID.test(id)) notFound()
  const s = await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  let o: Detail
  try { o = await rpc<Detail>('admin_order', { p_id: id }) } catch (e) {
    if (e instanceof RpcError && e.key !== 'forbidden') notFound()
    throw e
  }
  const [statuses, config] = await Promise.all([getStatuses(), getStoreConfig()])
  const c = { ...(config?.settings.currency ?? DEFAULT_CURRENCY), code: o.order.currency }
  const money = (n: number) => formatMoney(n, locale, c)
  const statusName = Object.fromEntries(statuses.map((x) => [x.key, pick(x, 'name', locale)]))
  const Back = locale === 'ar' ? ArrowRight : ArrowLeft
  const cashPending = o.payments.find((p) => p.method === 'cash' && p.status === 'pending')
  const returnableItems = o.items.filter((i) => i.quantity - i.returned_quantity > 0)
  const sep = locale === 'ar' ? '، ' : ', '
  const variant = (i: { variant_name_en: string | null; variant_name_ar: string | null }) => (i.variant_name_en ? pick(i, 'variant_name', locale) : null)

  return (
    <>
      <Link href={`/${locale}/admin/orders`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink no-print">
        <Back size={15} aria-hidden /> {d.orders.title}
      </Link>
      <PageHeader title={o.order.reference}
        actions={<><AutoRefresh ms={30000} realtime="orders" /><PrintButton /></>}>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          <StatusPill status={o.status.key} label={pick(o.status, 'name', locale)} />
          <span className="num">{formatDateTime(o.order.created_at, locale)}</span>
          <span aria-hidden>·</span>
          <span>{pick(o.order_type, 'name', locale)}</span>
          {o.order.is_demo && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs">{d.orders.demo}</span>}
        </div>
      </PageHeader>

      {/* Packing slip header — print only */}
      <div className="hidden print:mb-4 print:block">
        <p className="text-lg font-semibold">{d.orders.printTitle} — {o.order.reference}</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title={d.common.items} pad={false}>
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.common.name}</th><th className="!text-end">{d.common.price}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.common.total}</th></tr></thead>
                <tbody>
                  {o.items.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <span className="font-medium">{pick(i, 'name', locale)}</span>
                        {variant(i) && <span className="text-muted"> · {variant(i)}</span>}
                        {i.options?.length > 0 && <span className="block text-xs text-muted">{i.options.map((op) => pick(op as { name_en: string; name_ar: string }, 'name', locale)).join(sep)}</span>}
                        {i.allocations?.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1.5">
                            {i.allocations.map((a, k) => (
                              <span key={k} className="num rounded bg-surface-2 px-1.5 py-0.5 text-[0.7rem] text-ink-soft" title={d.orders.batches}>
                                {a.lot_number} × {formatQty(a.quantity, locale)}{a.expiry_date ? ` · ${formatDate(a.expiry_date, locale, { day: 'numeric', month: 'short' })}` : ''}
                              </span>
                            ))}
                          </span>
                        )}
                        {i.returned_quantity > 0 && <span className="mt-1 block text-xs text-warning">{d.orders.returned}: <span className="num">{formatQty(i.returned_quantity, locale)}</span></span>}
                      </td>
                      <td className="num text-end">{money(i.unit_price)}</td>
                      <td className="num text-end">{formatQty(i.quantity, locale)}</td>
                      <td className="num text-end font-medium">{money(i.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-5 py-4">
              <dl className="ms-auto max-w-xs space-y-1.5 text-sm">
                <Row k={d.orders.subtotal} v={money(o.order.subtotal)} />
                {o.order.discount_total > 0 && <Row k={`${d.orders.discount}${o.discount_code ? ` (${o.discount_code})` : ''}`} v={`− ${money(o.order.discount_total)}`} />}
                {o.order.fee_total > 0 && <Row k={d.orders.fee} v={money(o.order.fee_total)} />}
                {o.order.tax_total > 0 && <Row k={d.orders.tax} v={money(o.order.tax_total)} />}
                <div className="flex justify-between gap-4 border-t border-line pt-2 text-base font-semibold"><dt>{d.common.total}</dt><dd className="num">{money(o.order.total)}</dd></div>
                {o.order.returned_total > 0 && <Row k={d.orders.returned} v={money(o.order.returned_total)} tone="text-warning" />}
              </dl>
            </div>
          </Panel>

          {s.can.staff && (
            <Panel title={d.orders.changeStatus} className="no-print">
              <StatusChanger orderId={o.order.id} next={o.next_statuses} />
            </Panel>
          )}

          {s.can.staff && o.returnable && returnableItems.length > 0 && (
            <Panel title={d.orders.returnTitle} className="no-print">
              <ReturnForm orderId={o.order.id} items={returnableItems} />
            </Panel>
          )}

          {(o.returns.length > 0 || o.refunds.length > 0) && (
            <Panel title={`${d.orders.returns} · ${d.orders.refunds}`}>
              <div className="space-y-4 text-sm">
                {o.returns.map((r) => (
                  <div key={r.id} className="rounded-[var(--radius-sm)] border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="num font-medium">{r.reference}</span>
                      <span className="num text-muted">{formatDateTime(r.created_at, locale)}</span>
                    </div>
                    <p className="mt-1 text-ink-soft">{r.reason}</p>
                    <ul className="mt-2 space-y-1 text-xs text-muted">
                      {(r.items ?? []).map((it, k) => (
                        <li key={k}>{pick(it, 'name', locale)} × <span className="num">{formatQty(it.quantity, locale)}</span> · {it.condition === 'damaged' ? d.orders.damaged : d.orders.resellable}</li>
                      ))}
                    </ul>
                    <p className="num mt-2 text-xs">{d.common.value}: {money(r.goods_value)}</p>
                  </div>
                ))}
                {o.refunds.map((f) => (
                  <div key={f.id} className="rounded-[var(--radius-sm)] border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="num font-medium">{money(f.amount)} · {d.orders.method[f.method as 'cash'] ?? f.method}</span>
                      <StatusPill status={f.status} label={f.status === 'pending' ? d.orders.paymentStatus.pending : f.status === 'completed' ? d.orders.paymentStatus.refunded : d.orders.paymentStatus.failed} />
                    </div>
                    {f.reason && <p className="mt-1 text-muted">{f.reason}</p>}
                    {f.reference && <p className="num mt-1 text-xs text-muted">{d.orders.refundRef}: {f.reference}</p>}
                    {f.status === 'pending' && s.can.staff && <div className="no-print"><RefundButtons refundId={f.id} /></div>}
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel title={d.orders.history}>
            <ol className="relative space-y-4 border-s border-line ps-5 text-sm">
              {o.history.map((h, k) => (
                <li key={k} className="relative">
                  <span aria-hidden className="absolute -start-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-bg bg-brand" />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium">{statusName[h.status] ?? h.status}</span>
                    <span className="num text-xs text-muted">{formatDateTime(h.changed_at, locale)}</span>
                    <span className="text-xs text-muted">· {h.by ?? d.orders.systemChange}</span>
                  </div>
                  {h.note && <p className="mt-0.5 text-ink-soft">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title={d.orders.customer}>
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 font-medium"><User size={15} className="text-muted" aria-hidden />{o.order.customer_name}</p>
              <p className="flex items-center gap-2"><Phone size={15} className="text-muted" aria-hidden />
                <a href={`tel:${o.order.customer_phone}`} className="num ltr hover:underline">{displayPhone(o.order.customer_phone)}</a></p>
              {o.order.customer_email && <p className="truncate"><a className="hover:underline" href={`mailto:${o.order.customer_email}`}>{o.order.customer_email}</a></p>}
              {o.customer && (
                <p className="text-xs text-muted">
                  {fmt(d.orders.ordersCount, { n: o.customer.orders })}{o.customer.has_account ? ` · ${d.orders.account}` : ''}
                  {s.can.staff && <> · <Link className="text-brand underline underline-offset-2 no-print" href={`/${locale}/admin/customers/${o.customer.id}`}>{d.common.view}</Link></>}
                </p>
              )}
            </div>
          </Panel>

          <Panel title={o.order_type.needs_address ? d.orders.delivery : d.orders.fulfilment}>
            <Dl rows={[
              [d.orders.orderType, pick(o.order_type, 'name', locale)],
              ...(o.zone ? [[d.orders.zone, pick(o.zone, 'name', locale)] as [string, React.ReactNode]] : []),
              ...(o.order.delivery_area ? [[d.common.area, o.order.delivery_area] as [string, React.ReactNode]] : []),
              ...(o.order.delivery_address ? [[d.common.address, o.order.delivery_address] as [string, React.ReactNode]] : []),
              ...(o.order.delivery_directions ? [[d.orders.directions, o.order.delivery_directions] as [string, React.ReactNode]] : []),
              ...(o.order.scheduled_for ? [[d.orders.scheduled, <span key="s" className="num">{formatDateTime(o.order.scheduled_for, locale)}</span>] as [string, React.ReactNode]] : []),
              ...(o.order.notes ? [[d.orders.customerNotes, o.order.notes] as [string, React.ReactNode]] : []),
            ]} />
            {o.order.cancel_reason && <p className="mt-3 rounded-[var(--radius-sm)] bg-danger-soft px-3 py-2 text-sm text-danger">{d.orders.cancelled}: {o.order.cancel_reason}</p>}
          </Panel>

          <Panel title={d.orders.payment}>
            <ul className="space-y-3 text-sm">
              {o.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{d.orders.method[p.method]} · <span className="num">{money(p.amount)}</span></span>
                  <StatusPill status={p.status} label={d.orders.paymentStatus[p.status as keyof typeof d.orders.paymentStatus] ?? p.status} />
                  {p.paid_at && <span className="num w-full text-xs text-muted">{formatDateTime(p.paid_at, locale)}</span>}
                  {p.failure_reason && <span className="w-full text-xs text-danger">{p.failure_reason}</span>}
                </li>
              ))}
            </ul>
            {cashPending && s.can.staff && !o.status.is_cancelled && (
              <div className="mt-4 no-print">
                <ActionButton op="markCashPaid" args={{ p_order_id: o.order.id }} className="btn btn-secondary btn-sm" confirm={`${d.orders.markPaid} — ${money(cashPending.amount)}`}>
                  {d.orders.markPaid}
                </ActionButton>
              </div>
            )}
          </Panel>

          <Panel title={d.orders.internalNotes} className="no-print">
            <NoteForm orderId={o.order.id} />
            {o.notes.length > 0 && (
              <ul className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
                {o.notes.map((n) => (
                  <li key={n.id}>
                    <p className="whitespace-pre-wrap">{n.body}</p>
                    <p className="mt-1 text-xs text-muted">{n.author ?? '—'} · <span className="num">{formatDateTime(n.created_at, locale)}</span></p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}

function Row({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return <div className={`flex justify-between gap-4 ${tone ?? ''}`}><dt className="text-muted">{k}</dt><dd className="num">{v}</dd></div>
}
