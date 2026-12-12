'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'
import { pick } from '@/lib/i18n/config'
import { addDays, businessDate, formatMoney, formatQty } from '@/lib/format'

export type Supplier = { id: string; name: string; contact_name: string | null; phone: string | null; email: string | null; address: string | null
  tax_number: string | null; payment_terms_days: number | null; notes: string | null; is_active: boolean; is_demo?: boolean
  items?: number; open_orders?: number; received_total?: number; last_receipt?: string | null }
export type StockOption = { inventory_id: string; name_en: string; name_ar: string; unit: string; sku: string | null; track_batches: boolean }
export type PoLine = { id?: string; inventory_id: string; quantity_ordered: number; quantity_received?: number; unit_cost: number; notes?: string | null
  name_en?: string; name_ar?: string; unit?: string; track_batches?: boolean; default_shelf_life_days?: number | null }

export function SupplierDialog({ supplier }: { supplier?: Supplier }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <Dialog title={supplier ? `${d.common.edit} · ${supplier.name}` : d.purchasing.newSupplier}
      trigger={(open) => supplier
        ? <button type="button" onClick={open} className="icon-btn h-8 w-8" aria-label={`${d.common.edit}: ${supplier.name}`}><Pencil size={15} aria-hidden /></button>
        : <button type="button" onClick={open} className="btn btn-secondary btn-sm"><Plus size={15} aria-hidden />{d.purchasing.newSupplier}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = Object.fromEntries(new FormData(e.currentTarget))
          if (await run('saveSupplier', { payload: { ...f, id: supplier?.id, is_active: f.is_active === 'on' } })) close()
        }}>
          <label className="sm:col-span-2"><span className="a-label">{d.common.name}</span><input name="name" required minLength={2} defaultValue={supplier?.name} className="input a-input" /></label>
          <label><span className="a-label">{d.purchasing.contact}</span><input name="contact_name" defaultValue={supplier?.contact_name ?? ''} className="input a-input" /></label>
          <label><span className="a-label">{d.common.phone}</span><input name="phone" type="tel" dir="ltr" defaultValue={supplier?.phone ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.common.email}</span><input name="email" type="email" dir="ltr" defaultValue={supplier?.email ?? ''} className="input a-input" /></label>
          <label><span className="a-label">{d.purchasing.taxNumber}</span><input name="tax_number" dir="ltr" defaultValue={supplier?.tax_number ?? ''} className="input a-input" /></label>
          <label className="sm:col-span-2"><span className="a-label">{d.common.address}</span><input name="address" defaultValue={supplier?.address ?? ''} className="input a-input" /></label>
          <label><span className="a-label">{d.purchasing.terms}</span><input name="payment_terms_days" type="number" min={0} defaultValue={supplier?.payment_terms_days ?? ''} className="input a-input num" /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input name="is_active" type="checkbox" defaultChecked={supplier?.is_active ?? true} className="h-4 w-4 accent-[var(--brand)]" />{d.common.active}</label>
          <label className="sm:col-span-2"><span className="a-label">{d.common.notes}</span><textarea name="notes" rows={2} defaultValue={supplier?.notes ?? ''} className="input a-input min-h-16 py-2" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** Draft purchase order: supplier, expected date, lines (item, qty, unit cost), tax & shipping. */
export function PoForm({ suppliers, items, po }: { suppliers: Supplier[]; items: StockOption[]
  po?: { id: string; supplier_id: string; expected_date: string | null; notes: string | null; tax_total: number; shipping_cost: number; items: PoLine[] } }) {
  const { d, locale, currency } = useAdmin()
  const router = useRouter()
  const { run, busy } = useMutation()
  const [supplier, setSupplier] = useState(po?.supplier_id ?? suppliers.find((s) => s.is_active)?.id ?? '')
  const [lines, setLines] = useState<(PoLine & { key: string })[]>(po?.items.map((l, i) => ({ ...l, key: `l${i}` })) ?? [{ key: 'l0', inventory_id: '', quantity_ordered: 1, unit_cost: 0 }])
  const [tax, setTax] = useState(String(po?.tax_total ?? 0))
  const [ship, setShip] = useState(String(po?.shipping_cost ?? 0))
  const subtotal = useMemo(() => lines.reduce((s, l) => s + (Number(l.quantity_ordered) || 0) * (Number(l.unit_cost) || 0), 0), [lines])
  const total = subtotal + (Number(tax) || 0) + (Number(ship) || 0)
  const money = (n: number) => formatMoney(n, locale, currency)
  const save = async (form: HTMLFormElement, submit: boolean) => {
    if (!form.reportValidity()) return
    const f = new FormData(form)
    const payload = { id: po?.id, supplier_id: supplier, expected_date: f.get('expected_date') || '', notes: f.get('notes') || '', tax_total: Number(tax) || 0,
      shipping_cost: Number(ship) || 0, submit, items: lines.filter((l) => l.inventory_id).map((l) => ({ inventory_id: l.inventory_id, quantity_ordered: Number(l.quantity_ordered), unit_cost: Number(l.unit_cost), notes: l.notes ?? '' })) }
    const res = await run('savePurchaseOrder', { payload })
    if (res && typeof res.data === 'string') router.push(`/${locale}/admin/purchasing/${res.data}`)
  }
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(e.currentTarget, false) }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="sm:col-span-2"><span className="a-label">{d.purchasing.supplier}</span>
          <select required value={supplier} onChange={(e) => setSupplier(e.target.value)} className="input a-input">
            <option value="" disabled>—</option>
            {suppliers.filter((s) => s.is_active || s.id === supplier).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
        <label><span className="a-label">{d.purchasing.expected}</span><input name="expected_date" type="date" defaultValue={po?.expected_date ?? ''} className="input a-input num" /></label>
      </div>
      <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-line">
        <table className="atable">
          <thead><tr><th>{d.purchasing.item}</th><th className="w-28">{d.common.quantity}</th><th className="w-32">{d.inventory.cost}</th><th className="!text-end">{d.common.total}</th><th className="w-10" /></tr></thead>
          <tbody>
            {lines.map((l) => {
              const upd = (patch: Partial<PoLine>) => setLines((ls) => ls.map((x) => x.key === l.key ? { ...x, ...patch } : x))
              const unit = items.find((i) => i.inventory_id === l.inventory_id)?.unit
              return (
                <tr key={l.key}>
                  <td><select required value={l.inventory_id} onChange={(e) => upd({ inventory_id: e.target.value })} className="input a-input !min-h-9 min-w-[14rem]" aria-label={d.purchasing.item}>
                    <option value="" disabled>—</option>
                    {items.map((i) => <option key={i.inventory_id} value={i.inventory_id}>{pick(i, 'name', locale)}{i.sku ? ` · ${i.sku}` : ''}</option>)}
                  </select></td>
                  <td><input type="number" required min="0.001" step="any" value={l.quantity_ordered} onChange={(e) => upd({ quantity_ordered: e.target.value as unknown as number })} className="input a-input num !min-h-9" aria-label={`${d.common.quantity}${unit ? ` (${unit})` : ''}`} /></td>
                  <td><input type="number" required min={0} step="0.001" value={l.unit_cost} onChange={(e) => upd({ unit_cost: e.target.value as unknown as number })} className="input a-input num !min-h-9" aria-label={d.inventory.cost} /></td>
                  <td className="num text-end">{money((Number(l.quantity_ordered) || 0) * (Number(l.unit_cost) || 0))}</td>
                  <td><button type="button" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="icon-btn h-8 w-8 text-danger disabled:opacity-30" aria-label={d.common.remove}><Trash2 size={14} aria-hidden /></button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLines((ls) => [...ls, { key: `l${Date.now()}`, inventory_id: '', quantity_ordered: 1, unit_cost: 0 }])}><Plus size={14} aria-hidden />{d.purchasing.addLine}</button>
      <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
        <label><span className="a-label">{d.common.notes}</span><textarea name="notes" rows={3} defaultValue={po?.notes ?? ''} className="input a-input min-h-20 py-2" /></label>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted">{d.orders.subtotal}</dt><dd className="num">{money(subtotal)}</dd></div>
          <div className="flex items-center justify-between gap-2"><dt className="text-muted">{d.purchasing.taxTotal}</dt><dd><input type="number" min={0} step="0.001" value={tax} onChange={(e) => setTax(e.target.value)} className="input a-input num !min-h-8 w-28" aria-label={d.purchasing.taxTotal} /></dd></div>
          <div className="flex items-center justify-between gap-2"><dt className="text-muted">{d.purchasing.shipping}</dt><dd><input type="number" min={0} step="0.001" value={ship} onChange={(e) => setShip(e.target.value)} className="input a-input num !min-h-8 w-28" aria-label={d.purchasing.shipping} /></dd></div>
          <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>{d.common.total}</dt><dd className="num">{money(total)}</dd></div>
        </dl>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn btn-secondary btn-sm" disabled={busy}>{d.common.save}</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={(e) => save(e.currentTarget.form!, true)}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.purchasing.submit}</button>
      </div>
    </form>
  )
}

/** Goods receipt against a PO (or a standalone delivery): accepted vs rejected per line, lot & dates for batch-tracked items. */
export function ReceiveForm({ poId, supplierId, lines }: { poId: string; supplierId: string; lines: PoLine[] }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const open = lines.filter((l) => (l.quantity_received ?? 0) < l.quantity_ordered)
  const [today] = useState(() => businessDate())
  const plus = (n: number) => addDays(today, n)
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault()
      const form = e.currentTarget
      const f = new FormData(form)
      const items = open.map((l) => ({
        po_item_id: l.id, quantity: Number(f.get(`q-${l.id}`)) || 0, quantity_rejected: Number(f.get(`r-${l.id}`)) || 0,
        rejection_reason: f.get(`rr-${l.id}`) || null, unit_cost: Number(f.get(`c-${l.id}`)), lot_number: f.get(`lot-${l.id}`) || null,
        production_date: f.get(`pd-${l.id}`) || null, expiry_date: f.get(`ed-${l.id}`) || null,
      })).filter((x) => x.quantity > 0 || x.quantity_rejected > 0)
      if (!items.length) return
      if (await run('receivePurchase', { payload: { purchase_order_id: poId, supplier_id: supplierId, invoice_number: f.get('invoice') || null, notes: f.get('notes') || null, items } })) form.reset()
    }}>
      <p className="text-sm text-muted">{d.purchasing.receiveHint}</p>
      <div className="space-y-3">
        {open.map((l) => {
          const remaining = l.quantity_ordered - (l.quantity_received ?? 0)
          return (
            <fieldset key={l.id} className="rounded-[var(--radius-sm)] border border-line p-4">
              <legend className="px-1 text-sm font-medium">{pick(l as { name_en: string; name_ar: string }, 'name', locale)} <span className="num font-normal text-muted">· ≤ {formatQty(remaining, locale)} {l.unit}</span></legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <label><span className="a-label">{d.purchasing.accepted}</span><input name={`q-${l.id}`} type="number" min={0} step="any" defaultValue={remaining} className="input a-input num" /></label>
                <label><span className="a-label">{d.purchasing.rejected}</span><input name={`r-${l.id}`} type="number" min={0} step="any" defaultValue={0} className="input a-input num" /></label>
                <label><span className="a-label">{d.inventory.cost}</span><input name={`c-${l.id}`} type="number" min={0} step="0.001" required defaultValue={l.unit_cost} className="input a-input num" /></label>
                {l.track_batches && <>
                  <label><span className="a-label">{d.inventory.lot}</span><input name={`lot-${l.id}`} dir="ltr" className="input a-input font-mono text-sm" /></label>
                  <label><span className="a-label">{d.inventory.production}</span><input name={`pd-${l.id}`} type="date" defaultValue={today} className="input a-input num" /></label>
                  <label><span className="a-label">{d.inventory.expiry}</span><input name={`ed-${l.id}`} type="date" min={today} defaultValue={l.default_shelf_life_days ? plus(l.default_shelf_life_days) : ''} className="input a-input num" /></label>
                </>}
                <label className="sm:col-span-3"><span className="a-label">{d.purchasing.rejectReason} ({d.common.optional})</span><input name={`rr-${l.id}`} className="input a-input" /></label>
              </div>
            </fieldset>
          )
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="a-label">{d.purchasing.invoice}</span><input name="invoice" dir="ltr" className="input a-input" /></label>
        <label><span className="a-label">{d.common.notes}</span><input name="notes" className="input a-input" /></label>
      </div>
      <div className="flex justify-end"><button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.purchasing.receive}</button></div>
    </form>
  )
}
