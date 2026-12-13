import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, Coins, FileBarChart, PackageX, ShieldAlert } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { daysUntil, formatDate, formatMoney, formatNumber, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, Kpi, PageHeader, Panel, Tabs } from '@/components/admin/ui'
import { ActionButton, SearchBox } from '@/components/admin/controls'
import { ProductVisual } from '@/components/product/product-visual'
import type { Visual } from '@/lib/types'

type Item = { inventory_id: string; kind: string; name_en: string; name_ar: string; sku: string | null; unit: string; quantity: number; sellable: number; threshold: number
  low: boolean; stock_value: number; batches: number; expiring: number; next_expiry: string | null; track_stock: boolean; track_batches: boolean; archived: boolean; visual: Visual }
type Res = { items: Item[]; summary: { low_stock: number; stock_value: number; tracked_items: number; value_at_risk: number; expired_batches: number; expiring_batches: number } }
const FILTERS = ['low', 'expiring', 'tracked', 'untracked'] as const

export default async function InventoryPage({ params, searchParams }: PageProps<'/[locale]/admin/inventory'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const s = await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const filter = one(sp.filter)
  const [res, config] = await Promise.all([rpc<Res>('admin_inventory', { p: { q: one(sp.q), filter } }), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const base = `/${locale}/admin/inventory`

  return (
    <>
      <PageHeader title={d.inventory.title} subtitle={d.inventory.subtitle} actions={<>
        <Link href={`${base}/report`} className="btn btn-ghost btn-sm"><FileBarChart size={15} aria-hidden />{d.inventory.report}</Link>
        {s.can.warehouse && res.summary.expired_batches > 0 && (
          <ActionButton op="writeOffExpired" args={{}} confirm={d.inventory.writeOffExpired} success={d.inventory.writeOffDone}>{d.inventory.writeOffExpired}</ActionButton>
        )}
      </>} />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label={d.inventory.summaryValue} value={money(res.summary.stock_value)} icon={Coins} hint={fmt(d.inventory.trackedItems, { n: res.summary.tracked_items })} />
        <Kpi label={d.inventory.atRisk} value={money(res.summary.value_at_risk)} icon={ShieldAlert} tone={res.summary.value_at_risk > 0 ? 'warn' : undefined} />
        <Kpi label={d.inventory.lowItems} value={formatNumber(res.summary.low_stock, locale)} icon={AlertTriangle} tone={res.summary.low_stock > 0 ? 'warn' : undefined} />
        <Kpi label={`${d.inventory.expiringBatches} / ${d.inventory.expiredBatches}`} value={`${formatNumber(res.summary.expiring_batches, locale)} / ${formatNumber(res.summary.expired_batches, locale)}`} icon={PackageX}
          tone={res.summary.expired_batches > 0 ? 'warn' : undefined} />
      </div>

      <Tabs items={[{ href: withParams(base, sp, { filter: null }), label: d.inventory.filters.all, active: !filter },
        ...FILTERS.map((f) => ({ href: withParams(base, sp, { filter: f }), label: d.inventory.filters[f], active: filter === f }))]} />
      <div className="mb-4 max-w-sm"><SearchBox placeholder={d.inventory.searchPlaceholder} /></div>

      <Panel pad={false}>
        {res.items.length === 0 ? <Empty text={d.inventory.empty} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.name}</th><th className="!text-end">{d.inventory.onHand}</th><th className="!text-end">{d.inventory.sellable}</th>
                <th className="!text-end">{d.products.threshold}</th><th className="!text-end">{d.inventory.value}</th><th>{d.inventory.nextExpiry}</th><th className="!text-end">{d.inventory.batches}</th></tr></thead>
              <tbody>
                {res.items.map((i) => (
                  <tr key={i.inventory_id}>
                    <td>
                      <Link href={`${base}/${i.inventory_id}`} className="flex items-center gap-3">
                        {/* archived items are dimmed by their picture and name only, so the small grey text stays readable */}
                        <span className={`h-10 w-10 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2 ${i.archived ? 'opacity-50 grayscale' : ''}`}><ProductVisual visual={i.visual} size="thumb" /></span>
                        <span className="min-w-0">
                          <span className={`block truncate font-medium hover:underline ${i.archived ? 'text-ink-soft' : ''}`}>{pick(i, 'name', locale)}</span>
                          <span className="num block text-xs text-muted">{i.sku ?? '—'} · {i.unit}{!i.track_stock ? ` · ${d.inventory.filters.untracked}` : ''}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="num text-end">{i.track_stock ? formatQty(i.quantity, locale) : d.common.none}</td>
                    <td className={`num text-end font-medium ${i.low ? 'text-warning' : ''}`}>{i.track_stock ? formatQty(i.sellable, locale) : d.common.none}</td>
                    <td className="num text-end text-muted">{i.track_stock ? formatQty(i.threshold, locale) : d.common.none}</td>
                    <td className="num text-end">{i.track_stock ? money(i.stock_value) : d.common.none}</td>
                    <td className="num">
                      {i.next_expiry ? <span className={daysUntil(i.next_expiry) < 0 ? 'text-danger' : i.expiring > 0 ? 'text-warning' : ''}>{formatDate(i.next_expiry, locale)}</span> : <span className="text-muted">{d.common.none}</span>}
                    </td>
                    <td className="num text-end">{i.track_batches ? formatNumber(i.batches, locale) : d.common.none}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
