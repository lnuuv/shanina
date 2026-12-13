'use client'
import Image from 'next/image'
import { useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { Dialog } from './controls'
import { ImageField } from './media'
import { StatusPill } from './ui'
import { ProductVisual } from '@/components/product/product-visual'
import { pick } from '@/lib/i18n/config'
import { fmt } from '@/lib/i18n'
import { mediaUrl } from '@/lib/env'
import type { Visual } from '@/lib/types'

export type Category = { id: string; slug: string; name_en: string; name_ar: string; description_en: string; description_ar: string; image_path: string | null
  visual: Visual; sort_order: number; is_active: boolean; product_count: number; active_products: number }

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60)

export function CategoryDialog({ category }: { category?: Category }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const [image, setImage] = useState<string | null>(category?.image_path ?? null)
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [touched, setTouched] = useState(Boolean(category))
  return (
    <Dialog title={category ? `${d.common.edit} · ${pick(category, 'name', locale)}` : d.categories.new}
      trigger={(open) => category
        ? <button type="button" onClick={open} className="icon-btn h-8 w-8" aria-label={`${d.common.edit}: ${pick(category, 'name', locale)}`}><Pencil size={15} aria-hidden /></button>
        : <button type="button" onClick={open} className="btn btn-primary btn-sm"><Plus size={15} aria-hidden />{d.categories.new}</button>}>
      {(close) => (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const payload = {
            id: category?.id, slug, name_en: f.get('name_en'), name_ar: f.get('name_ar'), description_en: f.get('description_en'), description_ar: f.get('description_ar'),
            image_path: image ?? '', visual: category?.visual ?? {}, is_active: f.get('is_active') === 'on', sort_order: category?.sort_order,
          }
          if (await run('saveCategory', { payload })) close()
        }}>
          <label><span className="a-label">{d.common.nameEn}</span><input name="name_en" required minLength={2} dir="ltr" defaultValue={category?.name_en} className="input a-input"
            onChange={(e) => { if (!touched) setSlug(slugify(e.target.value)) }} /></label>
          <label><span className="a-label">{d.common.nameAr}</span><input name="name_ar" required minLength={2} dir="rtl" defaultValue={category?.name_ar} className="input a-input" /></label>
          <label className="sm:col-span-2"><span className="a-label">{d.common.slug}</span>
            <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" dir="ltr" value={slug} onChange={(e) => { setTouched(true); setSlug(e.target.value.toLowerCase()) }} className="input a-input font-mono text-sm" /></label>
          <label className="sm:col-span-2"><span className="a-label">{d.common.descriptionEn}</span><textarea name="description_en" dir="ltr" rows={2} defaultValue={category?.description_en} className="input a-input min-h-16 py-2" /></label>
          <label className="sm:col-span-2"><span className="a-label">{d.common.descriptionAr}</span><textarea name="description_ar" dir="rtl" rows={2} defaultValue={category?.description_ar} className="input a-input min-h-16 py-2" /></label>
          <div className="sm:col-span-2"><ImageField label={d.common.image} value={image} onChange={setImage} folder="categories" /></div>
          <label className="flex items-center gap-2 text-sm"><input name="is_active" type="checkbox" defaultChecked={category?.is_active ?? true} className="h-4 w-4 accent-[var(--brand)]" />{d.common.visible}</label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={close} className="btn btn-ghost btn-sm">{d.common.cancel}</button>
            <button className="btn btn-primary btn-sm" disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.common.save}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function CategoryList({ items, canEdit }: { items: Category[]; canEdit: boolean }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  // Optimistic: the new order shows at once; it goes back if the server refuses, and follows the server's list when it arrives.
  const [list, setList] = useState(items)
  const [synced, setSynced] = useState(items)
  if (items !== synced) { setSynced(items); setList(items) }
  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const before = list
    const next = list.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    setList(next)
    if (!(await run('reorderCategories', { p_ids: next.map((c) => c.id) }, { success: false }))) setList(before)
  }
  return (
    <ul className="divide-y divide-line">
      {list.map((c, i) => {
        const img = mediaUrl(c.image_path)
        return (
          <li key={c.id} className="flex items-center gap-4 px-5 py-3.5">
            {canEdit && (
              <div className="flex flex-col">
                <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} className="icon-btn h-6 w-6 disabled:opacity-30" aria-label={`${d.common.moveUp}: ${pick(c, 'name', locale)}`}><ArrowUp size={14} aria-hidden /></button>
                <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} className="icon-btn h-6 w-6 disabled:opacity-30" aria-label={`${d.common.moveDown}: ${pick(c, 'name', locale)}`}><ArrowDown size={14} aria-hidden /></button>
              </div>
            )}
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
              {img ? <Image src={img} alt="" width={48} height={48} sizes="48px" className="h-full w-full object-cover" /> : <ProductVisual visual={c.visual} size="thumb" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{pick(c, 'name', locale)} <span className="text-sm font-normal text-muted">· {locale === 'ar' ? c.name_en : c.name_ar}</span></p>
              <p className="num truncate text-xs text-muted">/{c.slug} · {fmt(d.categories.products, { n: c.product_count })}{c.product_count !== c.active_products ? ` (${c.active_products} ${d.products.stateActive})` : ''}</p>
            </div>
            <StatusPill status={c.is_active ? 'ok' : 'empty'} label={c.is_active ? d.common.visible : d.common.hidden} />
            {canEdit && (
              <div className="flex items-center">
                <CategoryDialog category={c} />
                <button type="button" disabled={busy || c.product_count > 0} title={c.product_count > 0 ? d.categories.deleteHint : undefined}
                  className="icon-btn h-8 w-8 text-danger disabled:opacity-30" aria-label={`${d.common.delete}: ${pick(c, 'name', locale)}`}
                  onClick={() => { if (window.confirm(`${d.common.delete}: ${pick(c, 'name', locale)}\n${d.common.areYouSure}`)) run('deleteCategory', { p_id: c.id }) }}>
                  <Trash2 size={15} aria-hidden /></button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
