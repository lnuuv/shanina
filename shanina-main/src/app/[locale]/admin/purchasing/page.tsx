import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Plus } from 'lucide-react'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { suppliers as getSuppliers } from '@/lib/admin/purchasing'
import { displayPhone, formatDate, formatMoney, formatNumber, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, PageHeader, Panel, StatusPill, Tabs } from '@/components/admin/ui'
import { SupplierDialog } from '@/components/admin/purchasing'

type Res = {
  purchase_orders: { id: string; reference: string; status: string; supplier: string; order_date: string; expected_date: string | null; total: number; lines: number; progress: number }[]
  receipts: { id: string; reference: string; supplier: string; received_at: string; total_cost: number; invoice_number: string | null; po_reference: string | null; accepted: number; rejected: number }[]
}

export default async function PurchasingPage({ params, searchParams }: PageProps<'/[locale]/admin/purchasing'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'warehouse')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const tab = one(sp.tab) ?? 'orders'
  const [res, sups, config] = await Promise.all([rpc<Res>('admin_purchase_orders', { p: { status: one(sp.status) } }), getSuppliers(), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const base = `/${locale}/admin/purchasing`
  const status = (s: string) => d.purchasing.statuses[s as keyof typeof d.purchasing.statuses] ?? s

  return (
    <>
      <PageHeader title={d.purchasing.title} actions={<>
        <SupplierDialog />
        {sups.length > 0 && <Link href={`${base}/new`} className="btn btn-primary btn-sm"><Plus size={15} aria-hidden />{d.purchasing.newPo}</Link>}
      </>} />
      <Tabs items={[
        { href: withParams(base, sp, { tab: null }), label: d.purchasing.orders, active: tab === 'orders', count: res.purchase_orders.length },
        { href: withParams(base, sp, { tab: 'receipts' }), label: d.purchasing.receipts, active: tab === 'receipts', count: res.receipts.length },
        { href: withParams(base, sp, { tab: 'suppliers' }), label: d.purchasing.suppliers, active: tab === 'suppliers', count: sups.length },
      ]} />

      {tab === 'orders' && (
        <Panel pad={false}>
          {res.purchase_orders.length === 0 ? <Empty text={d.purchasing.empty} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.orders.reference}</th><th>{d.purchasing.supplier}</th><th>{d.common.status}</th><th>{d.purchasing.progress}</th><th>{d.common.date}</th><th>{d.purchasing.expected}</th><th className="!text-end">{d.common.total}</th></tr></thead>
                <tbody>
                  {res.purchase_orders.map((po) => (
                    <tr key={po.id}>
                      <td><Link href={`${base}/${po.id}`} className="num font-medium hover:underline">{po.reference}</Link><span className="block text-xs text-muted">{formatNumber(po.lines, locale)} {d.common.items}</span></td>
                      <td>{po.supplier}</td>
                      <td><StatusPill status={po.status} label={status(po.status)} /></td>
                      <td className="min-w-[8rem]">
                        <div className="flex items-center gap-2" dir="ltr">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--chart-track)]"><span className="block h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${po.progress}%` }} /></span>
                          <span className="num text-xs text-muted">{po.progress}%</span>
                        </div>
                      </td>
                      <td className="num">{formatDate(po.order_date, locale)}</td>
                      <td className="num">{po.expected_date ? formatDate(po.expected_date, locale) : d.common.none}</td>
                      <td className="num text-end">{money(po.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'receipts' && (
        <Panel pad={false}>
          {res.receipts.length === 0 ? <Empty text={d.purchasing.empty} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.orders.reference}</th><th>{d.purchasing.supplier}</th><th>{d.common.date}</th><th>{d.purchasing.invoice}</th><th className="!text-end">{d.purchasing.accepted}</th><th className="!text-end">{d.purchasing.rejected}</th><th className="!text-end">{d.common.total}</th></tr></thead>
                <tbody>
                  {res.receipts.map((r) => (
                    <tr key={r.id}>
                      <td><span className="num font-medium">{r.reference}</span>{r.po_reference && <span className="num block text-xs text-muted">{r.po_reference}</span>}</td>
                      <td>{r.supplier}</td>
                      <td className="num">{formatDate(r.received_at, locale)}</td>
                      <td className="num">{r.invoice_number ?? d.common.none}</td>
                      <td className="num text-end">{formatQty(r.accepted, locale)}</td>
                      <td className={`num text-end ${r.rejected > 0 ? 'text-warning' : ''}`}>{formatQty(r.rejected, locale)}</td>
                      <td className="num text-end">{money(r.total_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'suppliers' && (
        <Panel pad={false}>
          {sups.length === 0 ? <Empty text={d.purchasing.empty} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.common.name}</th><th>{d.purchasing.contact}</th><th className="!text-end">{d.purchasing.openOrders}</th><th className="!text-end">{d.purchasing.receivedTotal}</th><th>{d.purchasing.lastReceipt}</th><th>{d.common.status}</th><th /></tr></thead>
                <tbody>
                  {sups.map((s) => (
                    <tr key={s.id}>
                      <td><span className="font-medium">{s.name}</span>{s.is_demo && <span className="ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft">{d.common.demo}</span>}
                        {s.payment_terms_days != null && <span className="block text-xs text-muted">{d.purchasing.terms}: <span className="num">{s.payment_terms_days}</span></span>}</td>
                      <td>{s.contact_name ?? d.common.none}{s.phone && <a href={`tel:${s.phone}`} className="num ltr block text-xs text-muted hover:underline">{displayPhone(s.phone)}</a>}</td>
                      <td className="num text-end">{formatNumber(s.open_orders ?? 0, locale)}</td>
                      <td className="num text-end">{money(s.received_total ?? 0)}</td>
                      <td className="num">{s.last_receipt ? formatDate(s.last_receipt, locale) : d.common.none}</td>
                      <td><StatusPill status={s.is_active ? 'ok' : 'empty'} label={s.is_active ? d.common.active : d.common.inactive} /></td>
                      <td className="text-end"><SupplierDialog supplier={s} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
