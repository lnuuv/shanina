import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, RpcError } from '@/lib/admin/rpc'
import { purchasableItems, suppliers } from '@/lib/admin/purchasing'
import { displayPhone, formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Dl, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { ActionButton, PrintButton } from '@/components/admin/controls'
import { PoForm, ReceiveForm, type PoLine } from '@/components/admin/purchasing'

type Po = { id: string; reference: string; status: string; order_date: string; expected_date: string | null; subtotal: number; tax_total: number; shipping_cost: number; total: number
  notes: string | null; supplier_id: string; supplier: { id: string; name: string; phone: string | null }
  items: (PoLine & { id: string; quantity_received: number; line_total: number; name_en: string; name_ar: string; unit: string })[]
  receipts: { id: string; reference: string; received_at: string; total_cost: number; invoice_number: string | null
    items: { name_en: string; name_ar: string; quantity: number; quantity_rejected: number; rejection_reason: string | null; lot_number: string | null; expiry_date: string | null }[] | null }[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function PoPage({ params }: PageProps<'/[locale]/admin/purchasing/[id]'>) {
  const { locale, id } = await params
  if (!isLocale(locale) || !UUID.test(id)) notFound()
  await requireRole(locale, 'warehouse')
  const d = getAdminDictionary(locale)
  let po: Po
  try { po = await rpc<Po>('admin_purchase_order', { p_id: id }) } catch (e) {
    if (e instanceof RpcError && e.key !== 'forbidden') notFound()
    throw e
  }
  const config = await getStoreConfig()
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const Back = locale === 'ar' ? ArrowRight : ArrowLeft
  const draft = po.status === 'draft'
  const receivable = po.status === 'ordered' || po.status === 'partially_received'
  const [sups, items] = draft ? await Promise.all([suppliers(), purchasableItems()]) : [[], []]

  return (
    <>
      <Link href={`/${locale}/admin/purchasing`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink no-print"><Back size={15} aria-hidden /> {d.purchasing.title}</Link>
      <PageHeader title={po.reference} actions={<>
        <PrintButton />
        {draft && <ActionButton op="setPurchaseOrderStatus" args={{ p_id: po.id, p_status: 'ordered' }}>{d.purchasing.markOrdered}</ActionButton>}
        {(draft || (po.status === 'ordered' && po.receipts.length === 0)) && (
          <ActionButton op="setPurchaseOrderStatus" args={{ p_id: po.id, p_status: 'cancelled' }} confirm={d.purchasing.cancelPo} className="btn btn-ghost btn-sm text-danger">{d.purchasing.cancelPo}</ActionButton>
        )}
      </>}>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          <StatusPill status={po.status} label={d.purchasing.statuses[po.status as keyof typeof d.purchasing.statuses] ?? po.status} />
          <span>{po.supplier.name}</span>{po.supplier.phone && <a href={`tel:${po.supplier.phone}`} className="num ltr hover:underline">{displayPhone(po.supplier.phone)}</a>}
        </div>
      </PageHeader>

      {draft ? (
        <Panel className="max-w-5xl"><PoForm suppliers={sups} items={items} po={{ ...po, items: po.items }} /></Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Panel title={d.common.items} pad={false}>
              <div className="overflow-x-auto">
                <table className="atable">
                  <thead><tr><th>{d.purchasing.item}</th><th className="!text-end">{d.purchasing.ordered}</th><th className="!text-end">{d.purchasing.received}</th><th className="!text-end">{d.inventory.cost}</th><th className="!text-end">{d.common.total}</th></tr></thead>
                  <tbody>
                    {po.items.map((l) => (
                      <tr key={l.id}>
                        <td>{pick(l, 'name', locale)}<span className="block text-xs text-muted">{l.unit}</span></td>
                        <td className="num text-end">{formatQty(l.quantity_ordered, locale)}</td>
                        <td className={`num text-end ${l.quantity_received >= l.quantity_ordered ? 'text-success' : ''}`}>{formatQty(l.quantity_received, locale)}</td>
                        <td className="num text-end">{money(l.unit_cost)}</td>
                        <td className="num text-end">{money(l.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="ms-auto max-w-xs space-y-1.5 border-t border-line px-5 py-4 text-sm">
                <div className="flex justify-between"><dt className="text-muted">{d.orders.subtotal}</dt><dd className="num">{money(po.subtotal)}</dd></div>
                {po.tax_total > 0 && <div className="flex justify-between"><dt className="text-muted">{d.purchasing.taxTotal}</dt><dd className="num">{money(po.tax_total)}</dd></div>}
                {po.shipping_cost > 0 && <div className="flex justify-between"><dt className="text-muted">{d.purchasing.shipping}</dt><dd className="num">{money(po.shipping_cost)}</dd></div>}
                <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>{d.common.total}</dt><dd className="num">{money(po.total)}</dd></div>
              </dl>
            </Panel>
            {receivable && <Panel title={d.purchasing.receive} className="no-print"><ReceiveForm poId={po.id} supplierId={po.supplier.id} lines={po.items} /></Panel>}
          </div>
          <div className="min-w-0 space-y-6">
            <Panel title={d.orders.details}>
              <Dl rows={[[d.common.date, <span key="d" className="num">{formatDate(po.order_date, locale)}</span>],
                [d.purchasing.expected, po.expected_date ? <span key="e" className="num">{formatDate(po.expected_date, locale)}</span> : d.common.none],
                ...(po.notes ? [[d.common.notes, po.notes] as [string, React.ReactNode]] : [])]} />
            </Panel>
            <Panel title={d.purchasing.receipts}>
              {po.receipts.length === 0 ? <p className="text-sm text-muted">{d.purchasing.empty}</p> : (
                <ul className="space-y-4 text-sm">
                  {po.receipts.map((r) => (
                    <li key={r.id} className="rounded-[var(--radius-sm)] border border-line p-3">
                      <div className="flex justify-between gap-2"><span className="num font-medium">{r.reference}</span><span className="num">{money(r.total_cost)}</span></div>
                      <p className="num text-xs text-muted">{formatDateTime(r.received_at, locale)}{r.invoice_number ? ` · ${r.invoice_number}` : ''}</p>
                      <ul className="mt-2 space-y-1 text-xs">
                        {(r.items ?? []).map((it, i) => (
                          <li key={i}>{pick(it, 'name', locale)} · <span className="num">{formatQty(it.quantity, locale)}</span>
                            {it.lot_number && <span className="num font-mono text-muted"> · {it.lot_number}</span>}
                            {it.expiry_date && <span className="num text-muted"> · {formatDate(it.expiry_date, locale)}</span>}
                            {it.quantity_rejected > 0 && <span className="text-warning"> · {d.purchasing.rejected}: <span className="num">{formatQty(it.quantity_rejected, locale)}</span>{it.rejection_reason ? ` (${it.rejection_reason})` : ''}</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  )
}
