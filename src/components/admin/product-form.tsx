'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { GalleryField, ImageField } from './media'
import { Panel } from './ui'
import { ProductVisual } from '@/components/product/product-visual'
import { pick } from '@/lib/i18n/config'
import type { Visual } from '@/lib/types'

type Inv = { track_stock: boolean; track_batches: boolean; unit: string; low_stock_threshold: number | string; default_shelf_life_days: number | string | null
  min_sale_shelf_days: number | string; expiry_alert_days: number | string | null; quantity?: number }
type Variant = { id?: string; key: string; name_en: string; name_ar: string; sku: string | null; price_delta: number | string; is_default: boolean; is_available: boolean; inventory?: Inv | null }
type Option = { id?: string; key: string; name_en: string; name_ar: string; price_delta: number | string; is_default: boolean; is_available: boolean }
type Group = { id?: string; key: string; name_en: string; name_ar: string; min_select: number | string; max_select: number | string | null; options: Option[] }
export type ProductDetail = {
  id: string; slug: string; sku: string | null; name_en: string; name_ar: string; description_en: string; description_ar: string; category_id: string
  base_price: number; compare_at_price: number | null; is_active: boolean; is_available: boolean; is_featured: boolean; sort_order: number
  image_path: string | null; gallery: string[] | null; attributes: Record<string, unknown> & { visual?: Visual }; has_orders: boolean; is_demo: boolean
  variants: (Omit<Variant, 'key'>)[]; option_groups: (Omit<Group, 'options'> & { options: Omit<Option, 'key'>[] })[]; inventory: Inv | null
}
type Category = { id: string; name_en: string; name_ar: string }

const FORMS = ['bottle', 'carton', 'tub', 'jar', 'block']
const TONES = ['cream', 'sky', 'green', 'honey', 'olive']
const UNITS = ['pcs', 'bottle', 'carton', 'jar', 'tub', 'pack', 'block', 'kg', 'g', 'l']
let seq = 0
const k = () => `n${++seq}`
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80)
const str = (v: unknown) => (v == null ? '' : String(v))

export function ProductForm({ product, categories }: { product?: ProductDetail; categories: Category[] }) {
  const { d, locale } = useAdmin()
  const router = useRouter()
  const { run, busy } = useMutation()
  const a = product?.attributes ?? {}
  const [f, setF] = useState({
    name_en: product?.name_en ?? '', name_ar: product?.name_ar ?? '', slug: product?.slug ?? '', sku: product?.sku ?? '',
    category_id: product?.category_id ?? categories[0]?.id ?? '', description_en: product?.description_en ?? '', description_ar: product?.description_ar ?? '',
    base_price: str(product?.base_price), compare_at_price: str(product?.compare_at_price), sort_order: str(product?.sort_order ?? 0),
    is_active: product?.is_active ?? true, is_available: product?.is_available ?? true, is_featured: product?.is_featured ?? false,
    size_en: str(a.size_en), size_ar: str(a.size_ar), storage_en: str(a.storage_en), storage_ar: str(a.storage_ar),
    sell_by_weight: a.sell_by_weight === true,
  })
  const [slugTouched, setSlugTouched] = useState(Boolean(product))
  const [image, setImage] = useState<string | null>(product?.image_path ?? null)
  const [gallery, setGallery] = useState<string[]>(product?.gallery ?? [])
  const [visual, setVisual] = useState<{ form: string; tone: string }>({ form: a.visual?.form ?? 'bottle', tone: a.visual?.tone ?? 'cream' })
  const [variants, setVariants] = useState<Variant[]>((product?.variants ?? []).map((v) => ({ ...v, key: v.id ?? k() })))
  const [groups, setGroups] = useState<Group[]>((product?.option_groups ?? []).map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, key: o.id ?? k() })) })))
  const baseInv = (product?.variants?.[0]?.inventory ?? product?.inventory) as Inv | null | undefined
  const [inv, setInv] = useState<Inv>({
    track_stock: baseInv?.track_stock ?? true, track_batches: baseInv?.track_batches ?? true, unit: baseInv?.unit ?? 'pcs',
    low_stock_threshold: str(baseInv?.low_stock_threshold ?? 5), default_shelf_life_days: str(baseInv?.default_shelf_life_days),
    min_sale_shelf_days: str(baseInv?.min_sale_shelf_days ?? 0), expiry_alert_days: str(baseInv?.expiry_alert_days),
  })
  const set = <K extends keyof typeof f>(key: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [key]: v }))
  const label = useMemo(() => (locale === 'ar' ? f.name_ar : f.name_en), [locale, f.name_ar, f.name_en])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const attributes = { ...a, visual, size_en: f.size_en || undefined, size_ar: f.size_ar || undefined, storage_en: f.storage_en || undefined, storage_ar: f.storage_ar || undefined,
      sell_by_weight: f.sell_by_weight || undefined }
    const payload = {
      id: product?.id, name_en: f.name_en, name_ar: f.name_ar, slug: f.slug || slugify(f.name_en), sku: f.sku, category_id: f.category_id,
      description_en: f.description_en, description_ar: f.description_ar, base_price: Number(f.base_price), compare_at_price: f.compare_at_price,
      sort_order: Number(f.sort_order) || 0, is_active: f.is_active, is_available: f.is_available, is_featured: f.is_featured,
      image_path: image ?? '', gallery, attributes: JSON.parse(JSON.stringify(attributes)),
      variants: variants.map((v, i) => ({ id: v.id, name_en: v.name_en, name_ar: v.name_ar, sku: v.sku, price_delta: Number(v.price_delta) || 0,
        is_default: v.is_default || (i === 0 && !variants.some((x) => x.is_default)), is_available: v.is_available, sort_order: i + 1 })),
      option_groups: groups.map((g, i) => ({ id: g.id, key: g.key && !g.key.startsWith('n') ? g.key : slugify(g.name_en) || `group-${i + 1}`, name_en: g.name_en, name_ar: g.name_ar,
        min_select: Number(g.min_select) || 0, max_select: g.max_select === '' || g.max_select == null ? '' : Number(g.max_select), sort_order: i + 1,
        options: g.options.map((o, j) => ({ id: o.id, name_en: o.name_en, name_ar: o.name_ar, price_delta: Number(o.price_delta) || 0, is_default: o.is_default, is_available: o.is_available, sort_order: j + 1 })) })),
      inventory: { ...inv, low_stock_threshold: Number(inv.low_stock_threshold) || 0, min_sale_shelf_days: Number(inv.min_sale_shelf_days) || 0 },
    }
    const res = await run('saveProduct', { payload })
    if (res && !product && typeof res.data === 'string') router.push(`/${locale}/admin/products/${res.data}`)
  }

  const field = 'input a-input'
  return (
    <form onSubmit={save} className="pb-24">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title={d.products.details}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className="a-label">{d.common.nameEn}</span>
                <input required minLength={2} dir="ltr" value={f.name_en} className={field}
                  onChange={(e) => { set('name_en', e.target.value); if (!slugTouched) set('slug', slugify(e.target.value)) }} /></label>
              <label><span className="a-label">{d.common.nameAr}</span><input required minLength={2} dir="rtl" value={f.name_ar} onChange={(e) => set('name_ar', e.target.value)} className={field} /></label>
              <label><span className="a-label">{d.common.slug}</span>
                <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" dir="ltr" value={f.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase()) }} className={`${field} font-mono text-sm`} /></label>
              <label><span className="a-label">{d.common.sku} ({d.common.optional})</span><input dir="ltr" value={f.sku} onChange={(e) => set('sku', e.target.value)} className={`${field} font-mono text-sm`} /></label>
              <label className="sm:col-span-2"><span className="a-label">{d.products.category}</span>
                <select required value={f.category_id} onChange={(e) => set('category_id', e.target.value)} className={field}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{pick(c, 'name', locale)}</option>)}
                </select></label>
              <label className="sm:col-span-2"><span className="a-label">{d.common.descriptionEn}</span>
                <textarea dir="ltr" rows={3} value={f.description_en} onChange={(e) => set('description_en', e.target.value)} className={`${field} min-h-20 py-2`} /></label>
              <label className="sm:col-span-2"><span className="a-label">{d.common.descriptionAr}</span>
                <textarea dir="rtl" rows={3} value={f.description_ar} onChange={(e) => set('description_ar', e.target.value)} className={`${field} min-h-20 py-2`} /></label>
              <label><span className="a-label">{d.products.size} (EN)</span><input dir="ltr" value={f.size_en} onChange={(e) => set('size_en', e.target.value)} className={field} /></label>
              <label><span className="a-label">{d.products.size} (ع)</span><input dir="rtl" value={f.size_ar} onChange={(e) => set('size_ar', e.target.value)} className={field} /></label>
              <label><span className="a-label">{d.products.storage} (EN)</span><input dir="ltr" value={f.storage_en} onChange={(e) => set('storage_en', e.target.value)} className={field} /></label>
              <label><span className="a-label">{d.products.storage} (ع)</span><input dir="rtl" value={f.storage_ar} onChange={(e) => set('storage_ar', e.target.value)} className={field} /></label>
            </div>
          </Panel>

          <Panel title={d.products.variants}>
            <p className="mb-4 text-sm text-muted">{d.products.variantsHint}</p>
            {variants.length === 0 ? <p className="text-sm text-ink-soft">{d.products.noVariants}</p> : (
              <div className="space-y-3">
                {variants.map((v, i) => (
                  <fieldset key={v.key} className="grid gap-3 rounded-[var(--radius-sm)] border border-line p-3 sm:grid-cols-2 2xl:grid-cols-[1fr_1fr_9rem_7rem]">
                    <legend className="sr-only">{d.products.variants} {i + 1}</legend>
                    <input aria-label={d.common.nameEn} placeholder={d.common.nameEn} dir="ltr" required value={v.name_en} onChange={(e) => setVariants((vs) => vs.map((x) => x.key === v.key ? { ...x, name_en: e.target.value } : x))} className={field} />
                    <input aria-label={d.common.nameAr} placeholder={d.common.nameAr} dir="rtl" required value={v.name_ar} onChange={(e) => setVariants((vs) => vs.map((x) => x.key === v.key ? { ...x, name_ar: e.target.value } : x))} className={field} />
                    <input aria-label={d.common.sku} placeholder={d.common.sku} dir="ltr" value={v.sku ?? ''} onChange={(e) => setVariants((vs) => vs.map((x) => x.key === v.key ? { ...x, sku: e.target.value } : x))} className={`${field} font-mono text-xs placeholder:font-sans`} />
                    <input aria-label={d.products.priceDelta} placeholder={d.products.priceDelta} type="number" step="0.001" value={str(v.price_delta)} onChange={(e) => setVariants((vs) => vs.map((x) => x.key === v.key ? { ...x, price_delta: e.target.value } : x))} className={`${field} num`} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm sm:col-span-2 2xl:col-span-4">
                      <label className="flex items-center gap-1.5"><input type="radio" name="default-variant" checked={v.is_default} onChange={() => setVariants((vs) => vs.map((x) => ({ ...x, is_default: x.key === v.key })))} className="accent-[var(--brand)]" />{d.products.isDefault}</label>
                      <label className="flex items-center gap-1.5"><input type="checkbox" checked={v.is_available} onChange={(e) => setVariants((vs) => vs.map((x) => x.key === v.key ? { ...x, is_available: e.target.checked } : x))} className="accent-[var(--brand)]" />{d.common.active}</label>
                      {v.inventory && <span className="num text-xs text-muted">{d.products.stock}: {v.inventory.quantity} {v.inventory.unit}</span>}
                      <button type="button" className="icon-btn ms-auto h-8 w-8 text-danger" aria-label={`${d.common.remove}: ${v.name_en || i + 1}`} onClick={() => setVariants((vs) => vs.filter((x) => x.key !== v.key))}><Trash2 size={15} aria-hidden /></button>
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            <button type="button" className="btn btn-secondary btn-sm mt-4" onClick={() => setVariants((vs) => [...vs, { key: k(), name_en: '', name_ar: '', sku: '', price_delta: 0, is_default: vs.length === 0, is_available: true }])}>
              <Plus size={14} aria-hidden />{d.products.addVariant}</button>
          </Panel>

          <Panel title={d.products.optionGroups}>
            <p className="mb-4 text-sm text-muted">{d.products.optionsHint}</p>
            <div className="space-y-4">
              {groups.map((g, gi) => {
                const upd = (patch: Partial<Group>) => setGroups((gs) => gs.map((x) => x.key === g.key ? { ...x, ...patch } : x))
                return (
                  <fieldset key={g.key} className="rounded-[var(--radius-sm)] border border-line p-4">
                    <legend className="sr-only">{d.products.optionGroups} {gi + 1}</legend>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_5rem_5rem_auto]">
                      <input aria-label={d.common.nameEn} placeholder={d.common.nameEn} dir="ltr" required value={g.name_en} onChange={(e) => upd({ name_en: e.target.value })} className={field} />
                      <input aria-label={d.common.nameAr} placeholder={d.common.nameAr} dir="rtl" required value={g.name_ar} onChange={(e) => upd({ name_ar: e.target.value })} className={field} />
                      <input aria-label={d.products.minSelect} placeholder={d.products.minSelect} type="number" min={0} value={str(g.min_select)} onChange={(e) => upd({ min_select: e.target.value })} className={`${field} num`} />
                      <input aria-label={d.products.maxSelect} placeholder={d.products.maxSelect} type="number" min={1} value={str(g.max_select)} onChange={(e) => upd({ max_select: e.target.value })} className={`${field} num`} />
                      <button type="button" className="icon-btn h-10 w-10 text-danger" aria-label={`${d.common.remove}: ${g.name_en || gi + 1}`} onClick={() => setGroups((gs) => gs.filter((x) => x.key !== g.key))}><Trash2 size={15} aria-hidden /></button>
                    </div>
                    <ul className="mt-3 space-y-2 border-s-2 border-line ps-3">
                      {g.options.map((o) => {
                        const updO = (patch: Partial<Option>) => upd({ options: g.options.map((x) => x.key === o.key ? { ...x, ...patch } : x) })
                        return (
                          <li key={o.key} className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
                            <input aria-label={d.common.nameEn} placeholder={d.common.nameEn} dir="ltr" required value={o.name_en} onChange={(e) => updO({ name_en: e.target.value })} className={`${field} !min-h-9`} />
                            <input aria-label={d.common.nameAr} placeholder={d.common.nameAr} dir="rtl" required value={o.name_ar} onChange={(e) => updO({ name_ar: e.target.value })} className={`${field} !min-h-9`} />
                            <input aria-label={d.products.priceDelta} placeholder={d.products.priceDelta} type="number" step="0.001" value={str(o.price_delta)} onChange={(e) => updO({ price_delta: e.target.value })} className={`${field} num !min-h-9`} />
                            <div className="flex items-center gap-2 text-sm">
                              <label className="flex items-center gap-1.5"><input type="checkbox" checked={o.is_available} onChange={(e) => updO({ is_available: e.target.checked })} className="accent-[var(--brand)]" />{d.common.active}</label>
                              <button type="button" className="icon-btn h-8 w-8 text-danger" aria-label={`${d.common.remove}: ${o.name_en}`} onClick={() => upd({ options: g.options.filter((x) => x.key !== o.key) })}><Trash2 size={14} aria-hidden /></button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                    <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => upd({ options: [...g.options, { key: k(), name_en: '', name_ar: '', price_delta: 0, is_default: false, is_available: true }] })}>
                      <Plus size={14} aria-hidden />{d.products.addOption}</button>
                  </fieldset>
                )
              })}
            </div>
            <button type="button" className="btn btn-secondary btn-sm mt-4" onClick={() => setGroups((gs) => [...gs, { key: k(), name_en: '', name_ar: '', min_select: 0, max_select: 1, options: [] }])}>
              <Plus size={14} aria-hidden />{d.products.addGroup}</button>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title={d.common.price}>
            <div className="grid gap-4">
              <label><span className="a-label">{d.products.basePrice}</span><input required type="number" min={0} step="0.001" value={f.base_price} onChange={(e) => set('base_price', e.target.value)} className={`${field} num`} /></label>
              <label><span className="a-label">{d.products.compareAt} ({d.common.optional})</span><input type="number" min={0} step="0.001" value={f.compare_at_price} onChange={(e) => set('compare_at_price', e.target.value)} className={`${field} num`} />
                <span className="mt-1 block text-xs text-muted">{d.products.compareHint}</span></label>
              <div className="space-y-2.5 border-t border-line pt-4 text-sm">
                <Toggle checked={f.is_active} onChange={(v) => set('is_active', v)} label={d.products.stateActive} hint={d.products.activeHint} />
                <Toggle checked={f.is_available} onChange={(v) => set('is_available', v)} label={d.products.available} />
                <Toggle checked={f.is_featured} onChange={(v) => set('is_featured', v)} label={d.products.featured} />
                <Toggle checked={f.sell_by_weight} onChange={(v) => set('sell_by_weight', v)} label={d.products.sellByWeight} hint={d.products.sellByWeightHint} />
              </div>
              <label><span className="a-label">{d.common.sortOrder}</span><input type="number" step={1} value={f.sort_order} onChange={(e) => set('sort_order', e.target.value)} className={`${field} num w-28`} /></label>
            </div>
          </Panel>

          <Panel title={d.products.media}>
            <div className="space-y-5">
              <ImageField label={d.products.mainImage} value={image} onChange={setImage} />
              <GalleryField label={d.products.gallery} value={gallery} onChange={setGallery} />
              <div className="border-t border-line pt-4">
                <span className="a-label">{d.products.visual}</span>
                <div className="flex gap-4">
                  <div className="w-28 shrink-0 overflow-hidden rounded-[var(--radius-sm)]"><ProductVisual visual={visual} label={label} size="thumb" /></div>
                  <div className="grid flex-1 gap-3">
                    <label><span className="sr-only">{d.products.form}</span>
                      <select value={visual.form} onChange={(e) => setVisual((v) => ({ ...v, form: e.target.value }))} className={field} aria-label={d.products.form}>
                        {FORMS.map((x) => <option key={x} value={x}>{d.products.form}: {x}</option>)}</select></label>
                    <label><span className="sr-only">{d.products.tone}</span>
                      <select value={visual.tone} onChange={(e) => setVisual((v) => ({ ...v, tone: e.target.value }))} className={field} aria-label={d.products.tone}>
                        {TONES.map((x) => <option key={x} value={x}>{d.products.tone}: {x}</option>)}</select></label>
                  </div>
                </div>
              </div>
            </div>
          </Panel>

          <Panel title={d.products.stockSettings}>
            <div className="grid gap-4 text-sm">
              <Toggle checked={inv.track_stock} onChange={(v) => setInv((s) => ({ ...s, track_stock: v, track_batches: v && s.track_batches }))} label={d.products.trackStock} />
              <Toggle checked={inv.track_batches} disabled={!inv.track_stock} onChange={(v) => setInv((s) => ({ ...s, track_batches: v }))} label={d.products.trackBatches} />
              <div className="grid grid-cols-2 gap-3">
                <label><span className="a-label">{d.common.unit}</span>
                  <input list="units" dir="ltr" value={inv.unit} onChange={(e) => setInv((s) => ({ ...s, unit: e.target.value }))} className={field} />
                  <datalist id="units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist></label>
                <label><span className="a-label">{d.products.threshold}</span><input type="number" min={0} step="any" value={str(inv.low_stock_threshold)} onChange={(e) => setInv((s) => ({ ...s, low_stock_threshold: e.target.value }))} className={`${field} num`} /></label>
                {inv.track_batches && <>
                  <label><span className="a-label">{d.products.shelfLife}</span><input type="number" min={1} value={str(inv.default_shelf_life_days)} onChange={(e) => setInv((s) => ({ ...s, default_shelf_life_days: e.target.value }))} className={`${field} num`} /></label>
                  <label><span className="a-label">{d.products.minShelf}</span><input type="number" min={0} value={str(inv.min_sale_shelf_days)} onChange={(e) => setInv((s) => ({ ...s, min_sale_shelf_days: e.target.value }))} className={`${field} num`} /></label>
                  <label><span className="a-label">{d.products.alertDays}</span><input type="number" min={0} value={str(inv.expiry_alert_days)} onChange={(e) => setInv((s) => ({ ...s, expiry_alert_days: e.target.value }))} className={`${field} num`} /></label>
                </>}
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/92 backdrop-blur lg:start-[248px] no-print">
        <div className="mx-auto flex max-w-[1400px] items-center justify-end gap-2 px-4 py-3 md:px-8">
          {product && <ArchiveDelete product={product} />}
          <button className="btn btn-primary" disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" aria-hidden />}{busy ? d.common.saving : d.common.save}</button>
        </div>
      </div>
    </form>
  )
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-2.5 ${disabled ? 'opacity-50' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
      <span>{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  )
}

function ArchiveDelete({ product }: { product: ProductDetail }) {
  const { d, locale, toast } = useAdmin()
  const router = useRouter()
  const { run, busy } = useMutation()
  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
        onClick={() => run('archiveProduct', { p_id: product.id, p_archived: product.is_active })}>
        {product.is_active ? d.common.archive : d.common.restore}
      </button>
      <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={busy}
        onClick={async () => {
          if (!window.confirm(`${d.products.deleteOrArchive}: ${pick(product, 'name', locale)}\n${d.products.deletedOrArchived}\n${d.common.areYouSure}`)) return
          const res = await run('deleteProduct', { p_id: product.id }, { success: false })
          if (!res) return
          toast(res.data === 'deleted' ? d.common.saved : d.products.deletedOrArchived)
          if (res.data === 'deleted') router.push(`/${locale}/admin/products`)
        }}>{d.common.delete}</button>
    </>
  )
}
