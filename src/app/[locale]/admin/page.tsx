import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, CircleCheck, ShieldAlert, CircleDashed, Clock3, Coins, HandCoins, Hourglass, PackageOpen, PauseCircle, Receipt, ShoppingBag, TrendingUp } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, rpcOrNull } from '@/lib/admin/rpc'
import { DEFAULT_CURRENCY, formatDate, formatDateTime, formatMoney, formatNumber, type CurrencySettings } from '@/lib/format'
import { Empty, Kpi, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { AutoRefresh } from '@/components/admin/controls'
import { BarList, ColumnChart } from '@/components/admin/charts'
import type { Visual } from '@/lib/types'

type Overview = {
  kpis: { total_orders: number; today_orders: number; revenue: number; revenue_today: number; paid: number; unpaid: number; paid_today: number; unpaid_today: number; average_order_value: number; pending_orders: number; cancelled_orders: number }
  by_status: { key: string; name_en: string; name_ar: string; count: number }[]
  sales_by_day: { day: string; orders: number; revenue: number }[]
  recent_orders: { id: string; reference: string; customer_name: string; status: string; total: number; created_at: string }[]
  top_products: { product_id: string | null; is_deleted: boolean; name_en: string; name_ar: string; quantity: number; image_path: string | null; visual: Visual }[]
  low_stock: { inventory_id: string; name_en: string; name_ar: string; sellable: number; threshold: number; unit: string }[]
  expiring: { batch_id: string; lot_number: string; name_en: string; name_ar: string; quantity: number; expiry_date: string; days_left: number; state: string; value_at_risk: number }[]
  pending_refunds: number
  checklist: { key: string; ok: boolean }[]
  last_jobs: { job: string; source: string; started_at: string; ok: boolean }[]
  accepting: boolean
  currency: CurrencySettings | null
}

export default async function OverviewPage({ params, searchParams }: PageProps<'/[locale]/admin'>) {
  const { locale } = await params
  const denied = (await searchParams).denied === '1'
  if (!isLocale(locale)) notFound()
  const d = getAdminDictionary(locale)
  const s = await requireRole(locale, 'team')
  const [o, security] = await Promise.all([
    rpc<Overview>('admin_overview'),
    s.can.admin ? rpcOrNull<{ high24h: number }>('admin_security_events', { p: {} }) : Promise.resolve(null),
  ])
  const c = o.currency ?? DEFAULT_CURRENCY
  const money = (n: number) => formatMoney(n, locale, c)
  const statusName = Object.fromEntries(o.by_status.map((x) => [x.key, pick(x, 'name', locale)]))
  const base = `/${locale}/admin`
  // delivery is switched off for now, so its readiness check is not shown
  o.checklist = o.checklist.filter((x) => x.key !== 'delivery')
  const missing = o.checklist.filter((x) => !x.ok)
  const firstName = (s.fullName || s.email).split(/[\s@]/)[0]

  return (
    <>
      <PageHeader title={`${d.overview.greeting}${firstName ? `${locale === 'ar' ? '، ' : ', '}${firstName}` : ''}`} subtitle={d.overview.subtitle}
        actions={<AutoRefresh ms={30000} realtime="orders" />} />

      {denied && <p role="alert" className="mb-6 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{d.errors.forbidden}</p>}
      {security && security.high24h > 0 && (
        <Link href={`${base}/settings/team#security`} className="mb-6 flex items-center gap-3 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <ShieldAlert size={18} aria-hidden /> {d.team.security.high24h}: <span className="num">{formatNumber(security.high24h, locale)}</span>
        </Link>
      )}
      {!o.accepting && (
        <Link href={`${base}/settings#ordering`} className="mb-6 flex items-center gap-3 rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning">
          <PauseCircle size={18} aria-hidden /> {d.overview.paused}
        </Link>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label={d.overview.kpi.today} value={formatNumber(o.kpis.today_orders, locale)} icon={ShoppingBag} />
        <Kpi label={d.overview.kpi.revenueToday} value={money(o.kpis.revenue_today)} icon={Coins}
          hint={o.kpis.revenue_today > 0 ? fmt(d.overview.split, { paid: money(o.kpis.paid_today), unpaid: money(o.kpis.unpaid_today) }) : undefined} />
        <Kpi label={d.overview.kpi.pending} value={formatNumber(o.kpis.pending_orders, locale)} icon={Clock3} tone={o.kpis.pending_orders > 0 ? 'warn' : undefined} />
        <Kpi label={d.overview.kpi.total} value={formatNumber(o.kpis.total_orders, locale)} icon={Receipt} />
        <Kpi label={d.overview.kpi.revenue} value={money(o.kpis.revenue)} hint={d.overview.revenueNote} icon={TrendingUp} />
        <Kpi label={d.overview.kpi.paid} value={money(o.kpis.paid)} hint={d.overview.paidNote} icon={HandCoins} />
        <Kpi label={d.overview.kpi.unpaid} value={money(o.kpis.unpaid)} hint={d.overview.unpaidNote} icon={Hourglass} tone={o.kpis.unpaid > 0 ? 'warn' : undefined} />
        <Kpi label={d.overview.kpi.aov} value={money(o.kpis.average_order_value)} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={d.overview.sales14}>
          <ColumnChart title={d.overview.sales14} tableLabel={d.common.tableView} emptyText={d.overview.noOrders}
            data={o.sales_by_day.map((p) => ({
              label: `${formatDate(p.day, locale, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatNumber(p.orders, locale)} ${d.nav.orders}`,
              short: formatDate(p.day, locale, { day: 'numeric', month: 'numeric' }),
              value: p.revenue, display: money(p.revenue),
            }))} />
        </Panel>
        <Panel title={d.overview.byStatus}>
          <BarList emptyText={d.overview.noOrders}
            rows={o.by_status.filter((x) => x.count > 0).map((x) => ({ label: pick(x, 'name', locale), value: x.count, display: formatNumber(x.count, locale) }))} />
          {o.pending_refunds > 0 && <p className="mt-4 text-sm text-warning">{fmt(d.overview.refundsPending, { n: o.pending_refunds })}</p>}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title={d.overview.recent} pad={false} action={<Link href={`${base}/orders`} className="text-brand hover:underline">{d.common.view}</Link>}>
          {o.recent_orders.length === 0 ? <Empty text={d.overview.noOrders} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.orders.reference}</th><th>{d.common.customer}</th><th>{d.common.status}</th><th className="!text-end">{d.common.total}</th><th className="max-md:hidden">{d.orders.placed}</th></tr></thead>
                <tbody>
                  {o.recent_orders.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`${base}/orders/${r.id}`} className="num font-medium hover:underline">{r.reference}</Link></td>
                      <td className="max-w-[12rem] truncate">{r.customer_name}</td>
                      <td><StatusPill status={r.status} label={statusName[r.status] ?? r.status} /></td>
                      <td className="num text-end">{money(r.total)}</td>
                      <td className="num text-muted max-md:hidden">{formatDateTime(r.created_at, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title={d.overview.top} action={<span className="text-xs text-muted">{d.overview.topNote}</span>}>
          <BarList emptyText={d.overview.noTop} rows={o.top_products.map((p) => ({ label: p.is_deleted ? fmt(d.analytics.deletedProduct, { name: pick(p, 'name', locale) }) : pick(p, 'name', locale), value: p.quantity, display: formatNumber(p.quantity, locale) }))} />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={d.overview.lowStock} pad={false} action={<Link href={`${base}/inventory?filter=low`} className="text-brand hover:underline">{d.common.view}</Link>}>
          {o.low_stock.length === 0 ? <Empty text={d.overview.noLow} icon={CircleCheck} /> : (
            <ul className="divide-y divide-line text-sm">
              {o.low_stock.map((x) => (
                <li key={x.inventory_id}>
                  <Link href={`${base}/inventory/${x.inventory_id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2/60">
                    <span className="truncate">{pick(x, 'name', locale)}</span>
                    <span className="num shrink-0 text-warning">{formatNumber(x.sellable, locale)} / {formatNumber(x.threshold, locale)} {x.unit}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={d.overview.expiring} pad={false} action={<Link href={`${base}/inventory?filter=expiring`} className="text-brand hover:underline">{d.common.view}</Link>}>
          {o.expiring.length === 0 ? <Empty text={d.overview.noExpiring} icon={CircleCheck} /> : (
            <ul className="divide-y divide-line text-sm">
              {o.expiring.map((x) => (
                <li key={x.batch_id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate">{pick(x, 'name', locale)}</span>
                    <span className="num block text-xs text-muted">{x.lot_number} · {formatNumber(x.quantity, locale)} · {formatDate(x.expiry_date, locale)}</span>
                  </span>
                  <span className={`num shrink-0 text-xs font-semibold ${x.days_left < 0 ? 'text-danger' : 'text-warning'}`}>
                    {x.days_left < 0 ? d.overview.expired : x.days_left === 0 ? d.overview.today : fmt(d.overview.daysLeft, { n: x.days_left })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={d.overview.checklist}>
          {missing.length === 0 ? <p className="flex items-center gap-2 text-sm text-success"><CircleCheck size={16} aria-hidden /> {d.overview.checklistDone}</p> : (
            <ul className="space-y-2.5 text-sm">
              {o.checklist.map((x) => (
                <li key={x.key} className={`flex items-center gap-2.5 ${x.ok ? 'text-muted line-through decoration-line-strong' : ''}`}>
                  {x.ok ? <CircleCheck size={16} className="text-success" aria-hidden /> : <CircleDashed size={16} className="text-warning" aria-hidden />}
                  {d.overview.checks[x.key as keyof typeof d.overview.checks] ?? x.key}
                </li>
              ))}
            </ul>
          )}
          {o.last_jobs.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-xs font-medium text-muted">{d.overview.jobs}</p>
              <ul className="space-y-1.5 text-xs">
                {o.last_jobs.map((j, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">{j.ok ? <CircleCheck size={13} className="text-success" aria-hidden /> : <AlertTriangle size={13} className="text-danger" aria-hidden />}<span title={j.job}>{(d.overview.jobNames as Record<string, string>)[j.job] ?? j.job}</span></span>
                    <span className="num text-muted">{formatDateTime(j.started_at, locale)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
      {o.kpis.total_orders === 0 && <div className="mt-6"><Empty text={d.overview.noOrders} icon={PackageOpen} /></div>}
    </>
  )
}
