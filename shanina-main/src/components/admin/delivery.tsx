'use client'
import { useState } from 'react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'
import { pick } from '@/lib/i18n/config'

export type Zone = { id: string; name_en: string; name_ar: string; areas: string[]; fee: number; min_order: number; free_delivery_over: number | null
  estimated_minutes: number | null; is_active: boolean; sort_order: number; orders: number; is_demo: boolean }
export type OrderType = { key: string; name_en: string; name_ar: string; fee: number; min_order: number; is_enabled: boolean; needs_address: boolean }

const NEXT: Record<string, string> = { new: 'confirmed', confirmed: 'packed', packed: 'shipped', shipped: 'delivered' }

export function AdvanceButton({ orderId, status, label }: { orderId: string; status: string; label: string }) {
  const { run, busy } = useMutation()
  const next = NEXT[status]
  if (!next) return null
  return (
    <button type="button" disabled={busy} className="btn btn-secondary btn-sm w-full justify-center"
      onClick={() => run('changeOrderStatus', { p_order_id: orderId, p_status: next, p_note: null })}>
      {busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{label}
    </button>
  )
}

export function ZoneDialog({ zone }: { zone?: Zone }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <Dialog title={zone ? `${d.common.edit} · ${pick(zone, 'name', locale)}` : d.delivery.newZone}
      trigger={(open) => zone
        ? <button type="button" onClick={open} className="icon-btn h-8 w-8" aria-label={`${d.common.edit}: ${zone.name_en}`}><Pencil size={15} aria-hidden /></button>
        : <button type="button" onClick={open} className="btn btn-primary btn-sm"><Plus size={15} aria-hidden />{d.delivery.newZone}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const num = (k: string) => { const v = String(f.get(k) ?? '').trim(); return v === '' ? null : Number(v) }
          const payload = {
            id: zone?.id, name_en: f.get('name_en'), name_ar: f.get('name_ar'),
            areas: String(f.get('areas') ?? '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean),
            fee: num('fee') ?? 0, min_order: num('min_order') ?? 0, free_delivery_over: num('free_delivery_over') ?? '',
            estimated_minutes: num('estimated_minutes') ?? '', is_active: f.get('is_active') === 'on', sort_order: num('sort_order') ?? 0,
          }
          if (await run('saveDeliveryZone', { payload })) close()
        }}>
          <label><span className="a-label">{d.common.nameEn}</span><input name="name_en" required defaultValue={zone?.name_en} className="input a-input" dir="ltr" /></label>
          <label><span className="a-label">{d.common.nameAr}</span><input name="name_ar" required defaultValue={zone?.name_ar} className="input a-input" dir="rtl" /></label>
          <label className="sm:col-span-2"><span className="a-label">{d.delivery.areas}</span>
            <textarea name="areas" rows={2} defaultValue={zone?.areas.join(', ')} className="input a-input min-h-16 py-2" /></label>
          <label><span className="a-label">{d.delivery.fee}</span><input name="fee" type="number" min={0} step="0.001" required defaultValue={zone?.fee ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.delivery.minOrder}</span><input name="min_order" type="number" min={0} step="0.001" defaultValue={zone?.min_order ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.delivery.freeOver} ({d.common.optional})</span><input name="free_delivery_over" type="number" min={0} step="0.001" defaultValue={zone?.free_delivery_over ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.delivery.eta} ({d.common.optional})</span><input name="estimated_minutes" type="number" min={0} step={5} defaultValue={zone?.estimated_minutes ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.common.sortOrder}</span><input name="sort_order" type="number" step={1} defaultValue={zone?.sort_order ?? 0} className="input a-input num" /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input name="is_active" type="checkbox" defaultChecked={zone?.is_active ?? true} className="h-4 w-4 accent-[var(--brand)]" />{d.common.active}</label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function DeleteZone({ zone }: { zone: Zone }) {
  const { d, locale, toast } = useAdmin()
  const { run, busy } = useMutation()
  return (
    <button type="button" disabled={busy} className="btn btn-ghost btn-sm text-danger"
      onClick={async () => {
        if (!window.confirm(`${d.delivery.deleteZone}: ${pick(zone, 'name', locale)}\n${d.common.areYouSure}`)) return
        const res = await run('deleteDeliveryZone', { p_id: zone.id }, { success: false })
        if (res) toast(res.data === 'deleted' ? d.common.saved : d.delivery.zoneInUse)
      }}>{d.common.delete}</button>
  )
}

export function OrderTypeRow({ t }: { t: OrderType }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const [fee, setFee] = useState(String(t.fee))
  const [min, setMin] = useState(String(t.min_order))
  const dirty = fee !== String(t.fee) || min !== String(t.min_order)
  return (
    <tr>
      <td>
        <span className="font-medium">{pick(t, 'name', locale)}</span>
        {t.needs_address && <span className="block text-xs text-muted">{d.delivery.needsAddress}</span>}
      </td>
      <td><input aria-label={`${d.delivery.fee}: ${pick(t, 'name', locale)}`} type="number" min={0} step="0.001" value={fee} onChange={(e) => setFee(e.target.value)} className="input a-input num !min-h-9 w-28" /></td>
      <td><input aria-label={`${d.delivery.minOrder}: ${pick(t, 'name', locale)}`} type="number" min={0} step="0.001" value={min} onChange={(e) => setMin(e.target.value)} className="input a-input num !min-h-9 w-28" /></td>
      <td>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={t.is_enabled} disabled={busy} className="h-4 w-4 accent-[var(--brand)]"
            onChange={(e) => run('saveOrderType', { payload: { key: t.key, is_enabled: e.target.checked } })} />
          {t.is_enabled ? d.common.enabled : d.common.inactive}
        </label>
      </td>
      <td className="text-end">
        <button type="button" disabled={!dirty || busy} className="btn btn-secondary btn-sm"
          onClick={() => run('saveOrderType', { payload: { key: t.key, fee: Number(fee) || 0, min_order: Number(min) || 0 } })}>{d.common.save}</button>
      </td>
    </tr>
  )
}
