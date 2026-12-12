import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, RpcError } from '@/lib/admin/rpc'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, Kpi, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { AdjustDialog, BlockButton, CountDialog, ReceiveDialog, SettingsForm, type Batch, type InvSettings } from '@/components/admin/inventory'

type Item = InvSettings & { name_en: string; name_ar: string; sku: string | null; quantity: number; sellable: number; stock_value: number; last_cost: number | null; product_id: string
  batches: (Batch & { days_left: number | null; fefo_rank: number | null; unit_cost: number | null; supplier: string | null })[]
  movements: { id: number; type: string; quantity: number; balance_after: number; reason: string | null; created_at: string; source: string | null; lot_number: string | null; order_reference: string | null; by: string | null }[]
  suppliers: { supplier_id: string; name: string; default_cost: number | null; is_preferred: boolean }[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function InventoryItemPage({ params }: PageProps<'/[locale]/admin/inventory/[id]'>) {
  const { locale, id } = await params
  if (!isLocale(locale) || !UUID.test(id)) notFound()
  const s = await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  let it: Item
  try { it = await rpc<Item>('admin_inventory_item', { p_id: id }) } catch (e) {
    if (e instanceof RpcError && e.key !== 'forbidden') notFound()
    throw e
  }
  const config = await getStoreConfig()
  const money = (n: number | null) => (n == null ? d.common.none : formatMoney(n, locale, config?.settings.currency))
  const Back = locale === 'ar' ? ArrowRight : ArrowLeft
  const settings: InvSettings = { id: it.id, unit: it.unit, track_stock: it.track_stock, track_batches: it.track_batches, low_stock_threshold: it.low_stock_threshold,
    default_shelf_life_days: it.default_shelf_life_days, min_sale_shelf_days: it.min_sale_shelf_days, expiry_alert_days: it.expiry_alert_days }
  const typeLabel = (t: string) => d.inventory.types[t as keyof typeof d.inventory.types] ?? t
  const stateLabel = (t: string) => d.inventory.states[t as keyof typeof d.inventory.states] ?? t

  return (
    <>
      <Link href={`/${locale}/admin/inventory`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><Back size={15} aria-hidden /> {d.inventory.title}</Link>
      <PageHeader title={pick(it, 'name', locale)} subtitle={[it.sku, it.unit].filter(Boolean).join(' · ')}
        actions={s.can.warehouse && it.track_stock ? <><ReceiveDialog item={settings} /><AdjustDialog item={settings} batches={it.batches} /><CountDialog item={settings} batches={it.batches} /></> : undefined} />

      {!it.track_stock ? <Panel><p className="text-sm text-muted">{d.inventory.notTracked}</p></Panel> : (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Kpi label={d.inventory.onHand} value={`${formatQty(it.quantity, locale)} ${it.unit}`} />
          <Kpi label={d.inventory.sellable} value={`${formatQty(it.sellable, locale)} ${it.unit}`} tone={it.sellable <= it.low_stock_threshold ? 'warn' : undefined}
            hint={`${d.products.threshold}: ${formatQty(it.low_stock_threshold, locale)}`} />
          <Kpi label={d.inventory.value} value={money(it.stock_value)} />
          <Kpi label={d.inventory.cost} value={money(it.last_cost ?? it.batches.find((b) => b.unit_cost != null)?.unit_cost ?? null)} />
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {it.track_batches && (
            <Panel title={d.inventory.batches} pad={false} action={<span className="text-xs text-muted">{d.orders.batches}</span>}>
              {it.batches.length === 0 ? <Empty text={d.inventory.noBatches} /> : (
                <div className="overflow-x-auto">
                  <table className="atable">
                    <thead><tr><th>{d.inventory.fefo}</th><th>{d.inventory.lot}</th><th>{d.inventory.expiry}</th><th className="!text-end">{d.common.quantity}</th>
                      <th className="!text-end">{d.inventory.cost}</th><th>{d.inventory.state}</th>{s.can.warehouse && <th />}</tr></thead>
                    <tbody>
                      {it.batches.map((b) => (
                        <tr key={b.id} className={b.quantity === 0 ? 'text-muted' : ''}>
                          <td className="num">{b.fefo_rank ? <span className={`inline-grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${b.fefo_rank === 1 ? 'bg-brand text-on-brand' : 'bg-surface-2'}`}>{b.fefo_rank}</span> : d.common.none}</td>
                          <td><span className="num font-mono text-xs">{b.lot_number}</span>{b.supplier && <span className="block text-xs text-muted">{b.supplier}</span>}</td>
                          <td className="num">
                            {b.expiry_date ? formatDate(b.expiry_date, locale) : d.common.none}
                            {b.days_left != null && b.days_left >= 0 && b.quantity > 0 && <span className={`num block text-xs ${b.state === 'expiring' || b.state === 'unsellable' ? 'text-warning' : 'text-muted'}`}>{d.inventory.daysLeft}: {b.days_left}</span>}
                          </td>
                          <td className="num text-end">{formatQty(b.quantity, locale)}<span className="block text-xs text-muted">/ {formatQty(b.initial_quantity, locale)}</span></td>
                          <td className="num text-end">{money(b.unit_cost)}</td>
                          <td><StatusPill status={b.state} label={stateLabel(b.state)} />{b.blocked_reason && <span className="mt-1 block max-w-[12rem] truncate text-xs text-muted" title={b.blocked_reason}>{b.blocked_reason}</span>}</td>
                          {s.can.warehouse && <td className="text-end">{b.quantity > 0 && <BlockButton batch={b} />}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}

          <Panel title={d.inventory.movements} pad={false} action={<Link className="text-brand hover:underline" href={`/${locale}/admin/inventory/report?inventory=${it.id}`}>{d.inventory.ledger}</Link>}>
            {it.movements.length === 0 ? <Empty text={d.inventory.noMovements} /> : (
              <div className="max-h-[32rem] overflow-auto">
                <table className="atable">
                  <thead><tr><th>{d.common.date}</th><th>{d.common.type}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.inventory.balance}</th><th>{d.common.notes}</th></tr></thead>
                  <tbody>
                    {it.movements.map((m) => (
                      <tr key={m.id}>
                        <td className="num whitespace-nowrap text-xs text-muted">{formatDateTime(m.created_at, locale)}</td>
                        <td className="whitespace-nowrap">{typeLabel(m.type)}{m.lot_number && <span className="num block font-mono text-[0.7rem] text-muted">{m.lot_number}</span>}</td>
                        <td className={`num text-end font-medium ${m.quantity < 0 ? 'text-danger' : 'text-success'}`}>{m.quantity > 0 ? '+' : ''}{formatQty(m.quantity, locale)}</td>
                        <td className="num text-end">{formatQty(m.balance_after, locale)}</td>
                        <td className="max-w-[16rem] text-xs text-muted">
                          {m.order_reference && <span className="num me-1 text-ink-soft">{m.order_reference}</span>}{m.reason !== m.order_reference ? m.reason : null}{m.by && <span className="block">{m.by}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {s.can.warehouse ? <Panel title={d.inventory.settings}><SettingsForm item={settings} /></Panel> : null}
          {it.suppliers.length > 0 && (
            <Panel title={d.purchasing.suppliers}>
              <ul className="space-y-2 text-sm">
                {it.suppliers.map((sp) => (
                  <li key={sp.supplier_id} className="flex justify-between gap-3"><span>{sp.name}{sp.is_preferred ? ' ★' : ''}</span><span className="num text-muted">{money(sp.default_cost)}</span></li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
