import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isLocale, pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { getStatuses, one, withParams } from '@/lib/admin/data'
import { displayPhone, formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, PageHeader, Pager, Panel, StatusPill, Tabs } from '@/components/admin/ui'
import { AutoRefresh, DateFilter, SearchBox, SelectFilter } from '@/components/admin/controls'

type Row = { id: string; reference: string; customer_name: string; customer_phone: string; order_type: string; status: string; total: number; currency: string
  delivery_area: string | null; payment_method: string | null; payment_status: string | null; items: number; created_at: string; is_demo: boolean }
type Res = { total: number; status_counts: Record<string, number>; items: Row[] }
const PER = 30

export default async function OrdersPage({ params, searchParams }: PageProps<'/[locale]/admin/orders'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const page = Math.max(1, Number(one(sp.page)) || 1)
  const status = one(sp.status)
  const [res, statuses, config] = await Promise.all([
    rpc<Res>('admin_orders', { p: { q: one(sp.q), status, from: one(sp.from), to: one(sp.to), payment_status: one(sp.payment), limit: PER, offset: (page - 1) * PER } }),
    getStatuses(), getStoreConfig(),
  ])
  const base = `/${locale}/admin/orders`
  const currency = config?.settings.currency
  const all = Object.values(res.status_counts).reduce((a, b) => a + b, 0)
  const name = Object.fromEntries(statuses.map((s) => [s.key, pick(s, 'name', locale)]))

  return (
    <>
      <PageHeader title={d.orders.title} actions={<AutoRefresh realtime="orders" />} />
      <Tabs items={[
        { href: withParams(base, sp, { status: null, page: null }), label: d.all, active: !status, count: all },
        ...statuses.map((s) => ({ href: withParams(base, sp, { status: s.key, page: null }), label: name[s.key], active: status === s.key, count: res.status_counts[s.key] ?? 0 })),
      ]} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox placeholder={d.orders.searchPlaceholder} />
        <SelectFilter param="payment" label={d.orders.payment} options={[
          ...Object.entries(d.orders.paymentStatus).map(([k, v]) => ({ value: k, label: v }))]} />
        <DateFilter param="from" label={d.common.from} />
        <DateFilter param="to" label={d.common.to} />
      </div>
      <Panel pad={false}>
        {res.items.length === 0 ? <Empty text={d.orders.empty} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr>
                <th>{d.orders.reference}</th><th>{d.common.customer}</th><th>{d.common.status}</th><th>{d.orders.payment}</th>
                <th className="!text-end">{d.common.items}</th><th className="!text-end">{d.common.total}</th><th>{d.orders.placed}</th>
              </tr></thead>
              <tbody>
                {res.items.map((o) => (
                  <tr key={o.id}>
                    <td><Link href={`${base}/${o.id}`} className="num font-medium hover:underline">{o.reference}</Link>
                      {o.is_demo && <span className="ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft">{d.common.demo}</span>}</td>
                    <td><span className="block max-w-[14rem] truncate">{o.customer_name}</span><span className="num ltr block text-xs text-muted">{displayPhone(o.customer_phone)}</span></td>
                    <td><StatusPill status={o.status} label={name[o.status] ?? o.status} /></td>
                    <td className="text-xs">{o.payment_method ? <span>{d.orders.method[o.payment_method as 'cash'] ?? o.payment_method} · <span className={o.payment_status === 'paid' ? 'text-success' : 'text-muted'}>{d.orders.paymentStatus[o.payment_status as 'paid'] ?? o.payment_status}</span></span> : d.common.none}</td>
                    <td className="num text-end">{formatNumber(o.items, locale)}</td>
                    <td className="num text-end font-medium">{formatMoney(o.total, locale, currency)}</td>
                    <td className="num whitespace-nowrap text-muted">{formatDateTime(o.created_at, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.ceil(res.total / PER)} hrefFor={(n) => withParams(base, sp, { page: n })} labels={{ prev: d.common.previous, next: d.common.next }} />
      </Panel>
      <p className="mt-3 text-xs text-muted">{fmt(d.common.results, { n: res.total })}</p>
    </>
  )
}
