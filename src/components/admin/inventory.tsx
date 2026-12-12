'use client'
import { useState } from 'react'
import { Loader2, Lock, Unlock } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'
import { businessDate, formatDate, formatQty } from '@/lib/format'

export type Batch = { id: string; lot_number: string; quantity: number; initial_quantity: number; state: string; expiry_date: string | null
  production_date: string | null; is_blocked: boolean; blocked_reason: string | null }
export type InvSettings = { id: string; unit: string; track_stock: boolean; track_batches: boolean; low_stock_threshold: number
  default_shelf_life_days: number | null; min_sale_shelf_days: number; expiry_alert_days: number | null }

// Dialog content mounts on open, so these resolve to the business day at that moment.
const today = () => businessDate()
const plusDays = (n: number) => businessDate(n)

/** Add stock: a new batch (lot + dates + cost) for batch-tracked items, otherwise a positive movement. */
export function ReceiveDialog({ item }: { item: InvSettings }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <Dialog title={d.inventory.receive} trigger={(open) => <button type="button" onClick={open} className="btn btn-primary btn-sm">{d.inventory.receive}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const qty = Number(f.get('quantity'))
          const cost = String(f.get('unit_cost') ?? '').trim()
          const type = String(f.get('type'))
          const ok = item.track_batches
            ? await run('addStockBatch', { p_inventory_id: item.id, p_quantity: qty, p_lot_number: f.get('lot') || null, p_production_date: f.get('production') || null,
                p_expiry_date: f.get('expiry') || null, p_unit_cost: cost === '' ? null : Number(cost), p_reason: f.get('reason') || null, p_type: type })
            : await run('adjustStock', { p_inventory_id: item.id, p_quantity: qty, p_type: type, p_reason: f.get('reason') || d.inventory.receive, p_batch_id: null, p_unit_cost: cost === '' ? null : Number(cost) })
          if (ok) close()
        }}>
          <p className="text-sm text-muted sm:col-span-2">{d.inventory.receiveHint}</p>
          <label><span className="a-label">{d.common.quantity} ({item.unit})</span><input name="quantity" type="number" min="0.001" step="any" required className="input a-input num" /></label>
          <label><span className="a-label">{d.common.type}</span>
            <select name="type" className="input a-input" defaultValue="opening">
              <option value="opening">{d.inventory.types.opening}</option><option value="adjustment">{d.inventory.types.adjustment}</option>
            </select></label>
          {item.track_batches && <>
            <label><span className="a-label">{d.inventory.lot} ({d.common.optional})</span><input name="lot" dir="ltr" className="input a-input font-mono text-sm" /></label>
            <label><span className="a-label">{d.inventory.production}</span><input name="production" type="date" defaultValue={today()} className="input a-input num" /></label>
            <label className="sm:col-span-2"><span className="a-label">{d.inventory.expiry}</span>
              <input name="expiry" type="date" min={today()} required={!item.default_shelf_life_days}
                defaultValue={item.default_shelf_life_days ? plusDays(item.default_shelf_life_days) : ''} className="input a-input num" /></label>
          </>}
          <label><span className="a-label">{d.inventory.cost} ({d.common.optional})</span><input name="unit_cost" type="number" min={0} step="0.001" className="input a-input num" /></label>
          <label><span className="a-label">{d.common.reason} ({d.common.optional})</span><input name="reason" className="input a-input" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** Write-off (expired / damaged), return to supplier, or a signed manual adjustment. Reason always required. */
export function AdjustDialog({ item, batches }: { item: InvSettings; batches: Batch[] }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const [type, setType] = useState('waste_damaged')
  const live = batches.filter((b) => b.quantity > 0)
  return (
    <Dialog title={d.inventory.adjust} trigger={(open) => <button type="button" onClick={open} className="btn btn-secondary btn-sm">{d.inventory.adjust}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const ok = await run('adjustStock', { p_inventory_id: item.id, p_quantity: Number(f.get('quantity')), p_type: type, p_reason: f.get('reason'),
            p_batch_id: f.get('batch') || null, p_unit_cost: null })
          if (ok) close()
        }}>
          <label className="sm:col-span-2"><span className="a-label">{d.common.type}</span>
            <select value={type} onChange={(e) => setType(e.target.value)} className="input a-input">
              {(['waste_damaged', 'waste_expired', 'purchase_return', 'adjustment'] as const).map((t) => <option key={t} value={t}>{d.inventory.types[t]}</option>)}
            </select></label>
          <label><span className="a-label">{d.common.quantity} ({item.unit}){type === 'adjustment' ? ' ±' : ''}</span>
            <input name="quantity" type="number" step="any" min={type === 'adjustment' ? undefined : '0.001'} required className="input a-input num" /></label>
          {item.track_batches && (
            <label><span className="a-label">{d.inventory.lot}</span>
              <select name="batch" className="input a-input" defaultValue="">
                <option value="">{d.inventory.fefo}</option>
                {live.map((b) => <option key={b.id} value={b.id}>{b.lot_number} · {formatQty(b.quantity, locale)}{b.expiry_date ? ` · ${formatDate(b.expiry_date, locale)}` : ''}</option>)}
              </select></label>
          )}
          <label className="sm:col-span-2"><span className="a-label">{d.common.reason}</span><input name="reason" required minLength={2} className="input a-input" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function CountDialog({ item, batches }: { item: InvSettings; batches: Batch[] }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const live = batches.filter((b) => b.quantity > 0 || b.state !== 'empty')
  return (
    <Dialog title={d.inventory.count} trigger={(open) => <button type="button" onClick={open} className="btn btn-secondary btn-sm">{d.inventory.count}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const ok = await run('countStock', { p_inventory_id: item.id, p_counted: Number(f.get('counted')), p_batch_id: f.get('batch') || null, p_reason: f.get('reason') || null })
          if (ok) close()
        }}>
          {item.track_batches && (
            <label className="sm:col-span-2"><span className="a-label">{d.inventory.lot}</span>
              <select name="batch" required className="input a-input" defaultValue="">
                <option value="" disabled>—</option>
                {live.map((b) => <option key={b.id} value={b.id}>{b.lot_number} · {formatQty(b.quantity, locale)}{b.expiry_date ? ` · ${formatDate(b.expiry_date, locale)}` : ''}</option>)}
              </select></label>
          )}
          <label><span className="a-label">{d.inventory.counted} ({item.unit})</span><input name="counted" type="number" min={0} step="any" required className="input a-input num" /></label>
          <label><span className="a-label">{d.common.reason} ({d.common.optional})</span><input name="reason" className="input a-input" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function BlockButton({ batch }: { batch: Batch }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <button type="button" disabled={busy} className="btn btn-ghost btn-sm"
      onClick={() => {
        if (batch.is_blocked) { run('setBatchBlock', { p_batch_id: batch.id, p_blocked: false, p_reason: null }); return }
        const reason = window.prompt(`${d.inventory.blockReason} — ${batch.lot_number}`)
        if (reason && reason.trim().length >= 2) run('setBatchBlock', { p_batch_id: batch.id, p_blocked: true, p_reason: reason.trim() })
      }}>
      {batch.is_blocked ? <Unlock size={14} aria-hidden /> : <Lock size={14} aria-hidden />}{batch.is_blocked ? d.inventory.unblock : d.inventory.block}
    </button>
  )
}

export function SettingsForm({ item }: { item: InvSettings }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [track, setTrack] = useState(item.track_stock)
  const [batches, setBatches] = useState(item.track_batches)
  return (
    <form className="grid gap-4 text-sm" onSubmit={async (e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      await run('updateInventorySettings', { p_id: item.id, payload: {
        track_stock: track, track_batches: track && batches, unit: f.get('unit'), low_stock_threshold: Number(f.get('threshold')) || 0,
        default_shelf_life_days: f.get('shelf') ?? '', min_sale_shelf_days: Number(f.get('min_shelf')) || 0, expiry_alert_days: f.get('alert') ?? '',
      } })
    }}>
      <label className="flex items-center gap-2.5"><input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />{d.products.trackStock}</label>
      <label className={`flex items-center gap-2.5 ${track ? '' : 'opacity-50'}`}><input type="checkbox" disabled={!track} checked={track && batches} onChange={(e) => setBatches(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />{d.products.trackBatches}</label>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="a-label">{d.common.unit}</span><input name="unit" dir="ltr" defaultValue={item.unit} className="input a-input" /></label>
        <label><span className="a-label">{d.products.threshold}</span><input name="threshold" type="number" min={0} step="any" defaultValue={item.low_stock_threshold} className="input a-input num" /></label>
        <label><span className="a-label">{d.products.shelfLife}</span><input name="shelf" type="number" min={1} defaultValue={item.default_shelf_life_days ?? ''} className="input a-input num" /></label>
        <label><span className="a-label">{d.products.minShelf}</span><input name="min_shelf" type="number" min={0} defaultValue={item.min_sale_shelf_days} className="input a-input num" /></label>
        <label><span className="a-label">{d.products.alertDays}</span><input name="alert" type="number" min={0} defaultValue={item.expiry_alert_days ?? ''} className="input a-input num" /></label>
      </div>
      <div><button className="btn btn-secondary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button></div>
    </form>
  )
}
