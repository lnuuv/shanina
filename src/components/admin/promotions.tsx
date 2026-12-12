'use client'
import { useState } from 'react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'

export type Discount = { id: string; code: string; type: 'percent' | 'fixed'; value: number; min_order: number; starts_at: string | null; expires_at: string | null
  max_uses: number | null; max_uses_per_customer: number | null; used_count: number; is_active: boolean; is_public: boolean
  promo_title_en: string | null; promo_title_ar: string | null; live: boolean }

/** <input type="datetime-local"> works in the browser's zone; convert to/from ISO so the DB stores an exact instant. */
const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const dt = new Date(iso)
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const fromLocal = (v: FormDataEntryValue | null) => (v ? new Date(String(v)).toISOString() : '')

export function DiscountDialog({ discount }: { discount?: Discount }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [type, setType] = useState<'percent' | 'fixed'>(discount?.type ?? 'percent')
  return (
    <Dialog title={discount ? `${d.common.edit} · ${discount.code}` : d.promotions.new}
      trigger={(open) => discount
        ? <button type="button" onClick={open} className="icon-btn h-8 w-8" aria-label={`${d.common.edit}: ${discount.code}`}><Pencil size={15} aria-hidden /></button>
        : <button type="button" onClick={open} className="btn btn-primary btn-sm"><Plus size={15} aria-hidden />{d.promotions.new}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const payload = {
            id: discount?.id, code: f.get('code'), type, value: Number(f.get('value')), min_order: Number(f.get('min_order')) || 0,
            starts_at: fromLocal(f.get('starts_at')), expires_at: fromLocal(f.get('expires_at')), max_uses: f.get('max_uses') ?? '',
            max_uses_per_customer: f.get('max_uses_per_customer') ?? '', is_active: f.get('is_active') === 'on', is_public: f.get('is_public') === 'on',
            promo_title_en: f.get('promo_title_en'), promo_title_ar: f.get('promo_title_ar'),
          }
          if (await run('saveDiscount', { payload })) close()
        }}>
          <label><span className="a-label">{d.common.code}</span>
            <input name="code" required pattern="[A-Za-z0-9_-]{3,32}" dir="ltr" defaultValue={discount?.code} className="input a-input font-mono uppercase" /></label>
          <label><span className="a-label">{d.common.type}</span>
            <select value={type} onChange={(e) => setType(e.target.value as 'percent')} className="input a-input">
              <option value="percent">{d.promotions.percent}</option><option value="fixed">{d.promotions.fixed}</option></select></label>
          <label><span className="a-label">{d.common.value}{type === 'percent' ? ' (%)' : ''}</span>
            <input name="value" type="number" required min="0.001" max={type === 'percent' ? 100 : undefined} step={type === 'percent' ? '0.01' : '0.001'} defaultValue={discount?.value} className="input a-input num" /></label>
          <label><span className="a-label">{d.promotions.minOrder}</span><input name="min_order" type="number" min={0} step="0.001" defaultValue={discount?.min_order ?? 0} className="input a-input num" /></label>
          <label><span className="a-label">{d.promotions.starts} ({d.common.optional})</span><input name="starts_at" type="datetime-local" defaultValue={toLocal(discount?.starts_at ?? null)} className="input a-input num" /></label>
          <label><span className="a-label">{d.promotions.expires} ({d.common.optional})</span><input name="expires_at" type="datetime-local" defaultValue={toLocal(discount?.expires_at ?? null)} className="input a-input num" /></label>
          <label><span className="a-label">{d.promotions.maxUses} ({d.common.optional})</span><input name="max_uses" type="number" min={1} defaultValue={discount?.max_uses ?? ''} className="input a-input num" /></label>
          <label><span className="a-label">{d.promotions.perCustomer} ({d.common.optional})</span><input name="max_uses_per_customer" type="number" min={1} defaultValue={discount?.max_uses_per_customer ?? ''} className="input a-input num" /></label>
          <label className="flex items-center gap-2 text-sm"><input name="is_active" type="checkbox" defaultChecked={discount?.is_active ?? true} className="h-4 w-4 accent-[var(--brand)]" />{d.common.active}</label>
          <label className="flex items-center gap-2 text-sm"><input name="is_public" type="checkbox" defaultChecked={discount?.is_public ?? false} className="h-4 w-4 accent-[var(--brand)]" />{d.promotions.public}</label>
          <label><span className="a-label">{d.promotions.promoTitleEn}</span><input name="promo_title_en" dir="ltr" defaultValue={discount?.promo_title_en ?? ''} className="input a-input" /></label>
          <label><span className="a-label">{d.promotions.promoTitleAr}</span><input name="promo_title_ar" dir="rtl" defaultValue={discount?.promo_title_ar ?? ''} className="input a-input" /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
