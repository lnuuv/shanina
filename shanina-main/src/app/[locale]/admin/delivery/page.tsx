import Link from 'next/link'
import { notFound } from 'next/navigation'
import { MapPin, Phone } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { getStatuses } from '@/lib/admin/data'
import { displayPhone, formatMoney, formatNumber, formatTime } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { AutoRefresh } from '@/components/admin/controls'
import { AdvanceButton, DeleteZone, OrderTypeRow, ZoneDialog, type OrderType, type Zone } from '@/components/admin/delivery'

type Card = { id: string; reference: string; status: string; customer_name: string; customer_phone: string; area: string | null; address: string | null
  zone: string | null; zone_ar: string | null; items: number; total: number; created_at: string; payment_method: string | null; payment_status: string | null }
type Res = { board: { to_pack: Card[]; ready: Card[]; shipped: Card[]; delivered: Card[] }; zones: Zone[]; order_types: OrderType[] }

export default async function DeliveryPage({ params }: PageProps<'/[locale]/admin/delivery'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const s = await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  const [res, statuses, config] = await Promise.all([rpc<Res>('admin_delivery'), getStatuses(), getStoreConfig()])
  const currency = config?.settings.currency
  const money = (n: number) => formatMoney(n, locale, currency)
  const statusName = Object.fromEntries(statuses.map((x) => [x.key, pick(x, 'name', locale)]))
  const nextLabel: Record<string, string> = {
    new: `${d.orders.moveTo} ${statusName.confirmed ?? 'confirmed'}`, confirmed: `${d.orders.moveTo} ${statusName.packed ?? 'packed'}`,
    packed: `${d.orders.moveTo} ${statusName.shipped ?? 'shipped'}`, shipped: `${d.orders.moveTo} ${statusName.delivered ?? 'delivered'}`,
  }
  const columns: { key: keyof Res['board']; title: string }[] = [
    { key: 'to_pack', title: d.delivery.toPack }, { key: 'ready', title: d.delivery.ready }, { key: 'shipped', title: d.delivery.shipped },
  ]

  return (
    <>
      <PageHeader title={d.delivery.title} subtitle={d.delivery.subtitle} actions={<AutoRefresh realtime="orders" />} />

      <div className="grid items-start gap-5 lg:grid-cols-3">
        {columns.map((col) => {
          const cards = res.board[col.key]
          return (
            <section key={col.key} aria-label={col.title} className="flex min-w-0 flex-col rounded-[var(--radius-md)] bg-surface-2/60 p-3">
              <h2 className="flex items-center justify-between px-2 pb-3 pt-1 text-sm font-semibold">
                {col.title}<span className="num rounded-full bg-bg px-2 py-0.5 text-xs text-ink-soft">{formatNumber(cards.length, locale)}</span>
              </h2>
              {cards.length === 0 ? <p className="px-2 py-8 text-center text-sm text-muted">{d.delivery.empty}</p> : (
                <ul className="space-y-3">
                  {cards.map((c) => (
                    <li key={c.id} className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/${locale}/admin/orders/${c.id}`} className="num font-semibold hover:underline">{c.reference}</Link>
                        <StatusPill status={c.status} label={statusName[c.status] ?? c.status} />
                      </div>
                      <p className="mt-2 truncate text-sm">{c.customer_name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Phone size={12} aria-hidden />
                        <a href={`tel:${c.customer_phone}`} className="num ltr hover:underline">{displayPhone(c.customer_phone)}</a></p>
                      {(c.area || c.address) && (
                        <p className="mt-1 flex items-start gap-1.5 text-xs text-muted"><MapPin size={12} className="mt-0.5 shrink-0" aria-hidden />
                          <span>{[locale === 'ar' ? c.zone_ar : c.zone, c.area, c.address].filter(Boolean).join(locale === 'ar' ? '، ' : ', ')}</span></p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                        <span className="num text-muted">{formatTime(c.created_at, locale)} · {formatNumber(c.items, locale)} {d.common.items}</span>
                        <span className="num font-semibold">{money(c.total)}{c.payment_method === 'cash' && c.payment_status === 'pending' ? <span className="ms-1 font-normal text-warning">· {d.orders.method.cash}</span> : null}</span>
                      </div>
                      {s.can.staff && <div className="mt-3"><AdvanceButton orderId={c.id} status={c.status} label={nextLabel[c.status] ?? ''} /></div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {res.board.delivered.length > 0 && (
        <p className="mt-4 text-sm text-muted">{statusName.delivered}: <span className="num">{formatNumber(res.board.delivered.length, locale)}</span> · {d.overview.today}</p>
      )}

      <div className="mt-8 grid gap-6">
        <Panel title={d.delivery.zones} pad={false} action={s.can.admin ? <ZoneDialog /> : undefined}>
          {res.zones.length === 0 ? <Empty text={d.delivery.empty} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.delivery.zone}</th><th className="!text-end">{d.delivery.fee}</th><th className="!text-end">{d.delivery.minOrder}</th><th className="!text-end">{d.delivery.freeOver}</th><th>{d.common.status}</th>{s.can.admin && <th />}</tr></thead>
                <tbody>
                  {res.zones.map((z) => (
                    <tr key={z.id}>
                      <td>
                        <span className="font-medium">{pick(z, 'name', locale)}</span>{z.is_demo && <span className="ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft">{d.common.demo}</span>}
                        {z.areas.length > 0 && <span className="block max-w-[18rem] truncate text-xs text-muted">{z.areas.join(locale === 'ar' ? '، ' : ', ')}</span>}
                      </td>
                      <td className="num text-end">{money(z.fee)}</td>
                      <td className="num text-end">{money(z.min_order)}</td>
                      <td className="num text-end">{z.free_delivery_over != null ? money(z.free_delivery_over) : d.common.none}</td>
                      <td><StatusPill status={z.is_active ? 'ok' : 'empty'} label={z.is_active ? d.common.active : d.common.inactive} /></td>
                      {s.can.admin && <td className="whitespace-nowrap text-end"><ZoneDialog zone={z} /><DeleteZone zone={z} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title={d.delivery.orderTypes} pad={false}>
          <p className="px-5 pt-4 text-xs text-muted">{d.delivery.pickupNote}</p>
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.name}</th><th>{d.delivery.fee}</th><th>{d.delivery.minOrder}</th><th>{d.common.status}</th><th /></tr></thead>
              <tbody>
                {s.can.admin ? res.order_types.map((t) => <OrderTypeRow key={t.key} t={t} />) : res.order_types.map((t) => (
                  <tr key={t.key}><td>{pick(t, 'name', locale)}</td><td className="num">{money(t.fee)}</td><td className="num">{money(t.min_order)}</td><td>{t.is_enabled ? d.common.enabled : d.common.inactive}</td><td /></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  )
}
