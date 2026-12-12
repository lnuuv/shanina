import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { businessDate, formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, Kpi, PageHeader, Pager, Panel, StatusPill } from '@/components/admin/ui'
import { DateFilter, PrintButton, SelectFilter } from '@/components/admin/controls'

type Report = { valuation: number; by_type: { type: string; quantity: number; value: number }[]
  waste: { name_en: string; name_ar: string; type: string; quantity: number; value: number }[]
  expiry: { batch_id: string; lot_number: string; name_en: string; name_ar: string; quantity: number; expiry_date: string; days_left: number; state: string; value_at_risk: number }[] }
type Ledger = { total: number; items: { id: number; type: string; quantity: number; unit_cost: number | null; balance_after: number; reason: string | null; created_at: string
  name_en: string; name_ar: string; unit: string; lot_number: string | null; order_reference: string | null; receipt_reference: string | null; return_reference: string | null; by: string | null }[] }
const PER = 50

export default async function InventoryReportPage({ params, searchParams }: PageProps<'/[locale]/admin/inventory/report'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'team')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const to = one(sp.to) ?? businessDate()
  const from = one(sp.from) ?? businessDate(-29)
  const page = Math.max(1, Number(one(sp.page)) || 1)
  const type = one(sp.type)
  const [rep, led, config] = await Promise.all([
    rpc<Report>('inventory_report', { p_from: from, p_to: to }),
    rpc<Ledger>('admin_stock_movements', { p: { inventory_id: one(sp.inventory), type, from, to, limit: PER, offset: (page - 1) * PER } }),
    getStoreConfig(),
  ])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const typeLabel = (t: string) => d.inventory.types[t as keyof typeof d.inventory.types] ?? t
  const wasteValue = rep.waste.reduce((a, w) => a + Number(w.value), 0)
  const received = rep.by_type.find((x) => x.type === 'purchase_receipt')
  const base = `/${locale}/admin/inventory/report`
  const Back = locale === 'ar' ? ArrowRight : ArrowLeft

  return (
    <>
      <Link href={`/${locale}/admin/inventory`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink no-print"><Back size={15} aria-hidden /> {d.inventory.title}</Link>
      <PageHeader title={d.inventory.reportTitle} subtitle={`${formatDate(from, locale)} – ${formatDate(to, locale)}`} actions={<PrintButton />} />
      <div className="mb-5 flex flex-wrap items-center gap-3 no-print">
        <DateFilter param="from" label={d.common.from} fallback={from} />
        <DateFilter param="to" label={d.common.to} fallback={to} />
        <SelectFilter param="type" label={d.common.type} options={Object.entries(d.inventory.types).map(([k, v]) => ({ value: k, label: v }))} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3">
        <Kpi label={d.inventory.valuation} value={money(rep.valuation)} />
        <Kpi label={d.inventory.waste} value={money(wasteValue)} tone={wasteValue > 0 ? 'warn' : undefined} hint={d.inventory.period} />
        <Kpi label={d.inventory.receipts} value={received ? `${formatQty(received.quantity, locale)} · ${money(received.value)}` : d.common.none} hint={d.inventory.period} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title={d.inventory.byType} pad={false}>
          {rep.by_type.length === 0 ? <Empty text={d.inventory.noMovements} /> : (
            <table className="atable"><thead><tr><th>{d.common.type}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.common.value}</th></tr></thead>
              <tbody>{rep.by_type.map((x) => <tr key={x.type}><td>{typeLabel(x.type)}</td><td className="num text-end">{formatQty(x.quantity, locale)}</td><td className="num text-end">{money(x.value)}</td></tr>)}</tbody></table>
          )}
        </Panel>
        <Panel title={d.inventory.waste} pad={false}>
          {rep.waste.length === 0 ? <Empty text={d.common.empty} /> : (
            <table className="atable"><thead><tr><th>{d.common.name}</th><th>{d.common.type}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.common.value}</th></tr></thead>
              <tbody>{rep.waste.map((w, i) => <tr key={i}><td>{pick(w, 'name', locale)}</td><td>{typeLabel(w.type)}</td><td className="num text-end">{formatQty(w.quantity, locale)}</td><td className="num text-end">{money(w.value)}</td></tr>)}</tbody></table>
          )}
        </Panel>
      </div>

      {rep.expiry.length > 0 && (
        <Panel title={d.overview.expiring} pad={false} className="mb-6">
          <div className="overflow-x-auto">
            <table className="atable"><thead><tr><th>{d.common.name}</th><th>{d.inventory.lot}</th><th>{d.inventory.expiry}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.inventory.atRisk}</th><th>{d.inventory.state}</th></tr></thead>
              <tbody>{rep.expiry.map((e) => (
                <tr key={e.batch_id}><td>{pick(e, 'name', locale)}</td><td className="num font-mono text-xs">{e.lot_number}</td><td className="num">{formatDate(e.expiry_date, locale)}</td>
                  <td className="num text-end">{formatQty(e.quantity, locale)}</td><td className="num text-end">{money(e.value_at_risk)}</td>
                  <td><StatusPill status={e.state} label={d.inventory.states[e.state as keyof typeof d.inventory.states] ?? e.state} /></td></tr>))}
              </tbody></table>
          </div>
        </Panel>
      )}

      <Panel title={`${d.inventory.ledger} (${led.total})`} pad={false}>
        {led.items.length === 0 ? <Empty text={d.inventory.noMovements} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.date}</th><th>{d.common.name}</th><th>{d.common.type}</th><th className="!text-end">{d.common.quantity}</th><th className="!text-end">{d.inventory.balance}</th><th>{d.common.notes}</th></tr></thead>
              <tbody>
                {led.items.map((m) => (
                  <tr key={m.id}>
                    <td className="num whitespace-nowrap text-xs text-muted">{formatDateTime(m.created_at, locale)}</td>
                    <td>{pick(m, 'name', locale)}{m.lot_number && <span className="num block font-mono text-[0.7rem] text-muted">{m.lot_number}</span>}</td>
                    <td className="whitespace-nowrap">{typeLabel(m.type)}</td>
                    <td className={`num text-end ${m.quantity < 0 ? 'text-danger' : 'text-success'}`}>{m.quantity > 0 ? '+' : ''}{formatQty(m.quantity, locale)} <span className="text-xs text-muted">{m.unit}</span></td>
                    <td className="num text-end">{formatQty(m.balance_after, locale)}</td>
                    <td className="max-w-[18rem] text-xs text-muted">{[m.order_reference, m.receipt_reference, m.return_reference].filter(Boolean).join(' · ')}{m.reason && m.reason !== m.order_reference ? ` ${m.reason}` : ''}{m.by && <span className="block">{m.by}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.ceil(led.total / PER)} hrefFor={(n) => withParams(base, sp, { page: n })} labels={{ prev: d.common.previous, next: d.common.next }} />
      </Panel>
    </>
  )
}
