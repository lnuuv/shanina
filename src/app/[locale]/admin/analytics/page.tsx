import { notFound } from 'next/navigation'
import { isLocale, pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { businessDate, formatDate, formatMoney, formatNumber, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, Kpi, PageHeader, Panel, Tabs } from '@/components/admin/ui'
import { DateFilter } from '@/components/admin/controls'
import { BarList, ColumnChart } from '@/components/admin/charts'

type Named = { name_en: string; name_ar: string }
type A = {
  daily: { day: string; orders: number; revenue: number }[]
  by_hour: { hour: number; orders: number }[]
  summary: { orders: number; revenue: number; paid: number; unpaid: number; gross: number; units: number; customers: number; discounts: number; fees: number; returns: number; cancelled: number; average_order_value: number }
  inventory: { waste: (Named & { type: string; quantity: number; value: number })[]; valuation: number }
  by_payment: { key: string; orders: number; revenue: number }[]
  by_category: (Named & { revenue: number; is_other: boolean })[]
  top_products: (Named & { revenue: number; quantity: number; product_id: string | null; is_deleted: boolean })[]
  by_order_type: (Named & { key: string; orders: number; revenue: number })[]
}
const RANGES = ['7', '30', '90', '365'] as const

export default async function AnalyticsPage({ params, searchParams }: PageProps<'/[locale]/admin/analytics'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const custom = one(sp.from) && one(sp.to)
  const range = (RANGES as readonly string[]).includes(one(sp.range) ?? '') ? one(sp.range)! : '30'
  const to = custom ? one(sp.to)! : businessDate()
  const from = custom ? one(sp.from)! : businessDate(1 - Number(range))
  const [a, config] = await Promise.all([rpc<A>('admin_analytics', { p_from: from, p_to: to }), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const base = `/${locale}/admin/analytics`

  // Long periods read better by month than as hundreds of hairline columns.
  const monthly = a.daily.length > 120
  const series = monthly
    ? Object.values(a.daily.reduce<Record<string, { key: string; orders: number; revenue: number }>>((acc, p) => {
        const k = p.day.slice(0, 7)
        acc[k] ??= { key: k, orders: 0, revenue: 0 }
        acc[k].orders += p.orders; acc[k].revenue += Number(p.revenue)
        return acc
      }, {})).map((m) => ({
        label: `${formatDate(`${m.key}-01`, locale, { month: 'long', year: 'numeric' })} · ${formatNumber(m.orders, locale)} ${d.analytics.orders}`,
        short: formatDate(`${m.key}-01`, locale, { month: 'short' }), value: m.revenue, display: money(m.revenue) }))
    : a.daily.map((p) => ({
        label: `${formatDate(p.day, locale, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatNumber(p.orders, locale)} ${d.analytics.orders}`,
        short: formatDate(p.day, locale, { day: 'numeric', month: 'numeric' }), value: Number(p.revenue), display: money(p.revenue) }))
  const hours = Array.from({ length: 24 }, (_, h) => {
    const n = a.by_hour.find((x) => x.hour === h)?.orders ?? 0
    return { label: `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`, short: String(h), value: n, display: formatNumber(n, locale) }
  })
  const methodName = (k: string) => d.orders.method[k as 'cash'] ?? k
  const productName = (p: A['top_products'][number]) => (p.is_deleted ? fmt(d.analytics.deletedProduct, { name: pick(p, 'name', locale) }) : pick(p, 'name', locale))
  const wasteValue = a.inventory.waste.reduce((s, w) => s + Number(w.value), 0)

  return (
    <>
      <PageHeader title={d.analytics.title} subtitle={`${d.analytics.subtitle} · ${formatDate(from, locale)} – ${formatDate(to, locale)}`} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <Tabs items={RANGES.map((r) => ({ href: withParams(base, {}, { range: r === '30' ? null : r }), label: d.analytics.ranges[r], active: !custom && range === r }))} />
        <div className="mb-5 flex flex-wrap gap-3">
          <DateFilter param="from" label={d.common.from} fallback={from} />
          <DateFilter param="to" label={d.common.to} fallback={to} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label={d.analytics.revenue} value={money(a.summary.revenue)} hint={d.analytics.revenueNote} />
        <Kpi label={d.analytics.paid} value={money(a.summary.paid)} hint={d.analytics.paidNote} />
        <Kpi label={d.analytics.unpaid} value={money(a.summary.unpaid)} hint={d.analytics.unpaidNote} tone={a.summary.unpaid > 0 ? 'warn' : undefined} />
        <Kpi label={d.analytics.orders} value={formatNumber(a.summary.orders, locale)} hint={a.summary.cancelled ? `${d.analytics.cancelled}: ${formatNumber(a.summary.cancelled, locale)}` : undefined} />
        <Kpi label={d.analytics.aov} value={money(a.summary.average_order_value)} />
        <Kpi label={d.analytics.customers} value={formatNumber(a.summary.customers, locale)} />
        <Kpi label={d.analytics.units} value={formatNumber(a.summary.units, locale)} />
        <Kpi label={d.analytics.discounts} value={money(a.summary.discounts)} />
        {a.summary.fees > 0 && <Kpi label={d.analytics.fees} value={money(a.summary.fees)} />}
        <Kpi label={d.analytics.returns} value={money(a.summary.returns)} tone={a.summary.returns > 0 ? 'warn' : undefined} />
      </div>

      <Panel title={monthly ? d.analytics.monthly : d.analytics.daily} className="mt-6">
        <ColumnChart title={monthly ? d.analytics.monthly : d.analytics.daily} data={series} height={240} tableLabel={d.common.tableView} emptyText={d.analytics.noData} />
      </Panel>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title={d.analytics.byHour}>
          <ColumnChart title={d.analytics.byHour} data={hours} height={200} tableLabel={d.common.tableView} emptyText={d.analytics.noData} />
        </Panel>
        <Panel title={d.analytics.topProducts}>
          <BarList emptyText={d.analytics.noData} rows={[...a.top_products].sort((x, y) => Number(y.revenue) - Number(x.revenue)).map((p) => ({ label: productName(p), value: Number(p.revenue), display: `${money(p.revenue)} · ${formatNumber(p.quantity, locale)}` }))} />
        </Panel>
        <Panel title={d.analytics.byCategory}>
          <BarList emptyText={d.analytics.noData} rows={a.by_category.map((c) => ({ label: pick(c, 'name', locale), value: Number(c.revenue), display: money(c.revenue) }))} />
        </Panel>
        <Panel title={`${d.analytics.byPayment} · ${d.analytics.byType}`}>
          <BarList emptyText={d.analytics.noData} rows={[
            ...a.by_payment.map((p) => ({ label: methodName(p.key), value: Number(p.revenue), display: `${money(p.revenue)} · ${formatNumber(p.orders, locale)}` })),
          ]} />
          <div className="mt-5 border-t border-line pt-5">
            <BarList emptyText={d.analytics.noData} rows={a.by_order_type.map((t) => ({ label: pick(t, 'name', locale), value: Number(t.revenue), display: `${money(t.revenue)} · ${formatNumber(t.orders, locale)}` }))} />
          </div>
        </Panel>
      </div>

      <Panel title={`${d.analytics.waste} · ${money(wasteValue)}`} pad={false} className="mt-6">
        {a.inventory.waste.length === 0 ? <Empty text={d.analytics.noData} /> : (
          <table className="atable"><thead><tr><th>{d.common.name}</th><th>{d.common.type}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.common.value}</th></tr></thead>
            <tbody>{a.inventory.waste.map((w, i) => <tr key={i}><td>{pick(w, 'name', locale)}</td><td>{d.inventory.types[w.type as keyof typeof d.inventory.types] ?? w.type}</td><td className="num text-end">{formatQty(w.quantity, locale)}</td><td className="num text-end">{money(w.value)}</td></tr>)}</tbody></table>
        )}
      </Panel>
    </>
  )
}
