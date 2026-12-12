import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Plus } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { formatMoney, formatNumber } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { mediaUrl } from '@/lib/env'
import { Empty, PageHeader, Panel, StatusPill, Tabs } from '@/components/admin/ui'
import { SearchBox, SelectFilter } from '@/components/admin/controls'
import { ProductVisual } from '@/components/product/product-visual'
import type { Visual } from '@/lib/types'

type Row = { id: string; slug: string; sku: string | null; name_en: string; name_ar: string; image_path: string | null; visual: Visual; base_price: number
  is_active: boolean; is_available: boolean; is_featured: boolean; is_demo: boolean; variants: number; sold: number
  category: { id: string; name_en: string; name_ar: string }; stock: { in_stock: boolean; low_stock: boolean; available: number | null } }

export default async function ProductsPage({ params, searchParams }: PageProps<'/[locale]/admin/products'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const state = one(sp.state)
  const [rows, cats, config] = await Promise.all([
    rpc<Row[]>('admin_products', { p: { q: one(sp.q), category_id: one(sp.category), state } }),
    rpc<{ id: string; name_en: string; name_ar: string }[]>('admin_categories'),
    getStoreConfig(),
  ])
  const base = `/${locale}/admin/products`
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)

  return (
    <>
      <PageHeader title={d.products.title} actions={<Link href={`${base}/new`} className="btn btn-primary btn-sm"><Plus size={15} aria-hidden />{d.products.new}</Link>} />
      <Tabs items={[
        { href: withParams(base, sp, { state: null }), label: d.all, active: !state },
        { href: withParams(base, sp, { state: 'active' }), label: d.products.stateActive, active: state === 'active' },
        { href: withParams(base, sp, { state: 'featured' }), label: d.products.stateFeatured, active: state === 'featured' },
        { href: withParams(base, sp, { state: 'archived' }), label: d.products.stateArchived, active: state === 'archived' },
      ]} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="min-w-[16rem] flex-1 sm:max-w-sm"><SearchBox placeholder={d.products.searchPlaceholder} /></div>
        <SelectFilter param="category" label={d.products.category} options={cats.map((c) => ({ value: c.id, label: pick(c, 'name', locale) }))} />
      </div>
      <Panel pad={false}>
        {rows.length === 0 ? <Empty text={d.products.empty} action={{ href: `${base}/new`, label: d.products.new }} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.name}</th><th>{d.products.category}</th><th className="!text-end">{d.common.price}</th><th>{d.products.stock}</th><th className="!text-end">{d.products.sold}</th><th>{d.common.status}</th></tr></thead>
              <tbody>
                {rows.map((p) => {
                  const img = mediaUrl(p.image_path)
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`${base}/${p.id}`} className="flex items-center gap-3">
                          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {img ? <img src={img} alt="" className="h-full w-full object-cover" /> : <ProductVisual visual={p.visual} size="thumb" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium hover:underline">{pick(p, 'name', locale)}</span>
                            <span className="num block text-xs text-muted">{p.sku ?? p.slug}{p.variants > 0 ? ` · ${formatNumber(p.variants, locale)} ${d.products.variants}` : ''}</span>
                          </span>
                          {p.is_demo && <span className="rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft">{d.common.demo}</span>}
                        </Link>
                      </td>
                      <td className="text-ink-soft">{pick(p.category, 'name', locale)}</td>
                      <td className="num text-end">{money(p.base_price)}</td>
                      <td>
                        {p.stock.available != null
                          ? <span className={`num ${p.stock.low_stock ? 'text-warning' : !p.stock.in_stock ? 'text-danger' : ''}`}>{formatNumber(p.stock.available, locale)}</span>
                          : <span className={p.stock.in_stock ? 'text-muted' : 'text-danger'}>{p.stock.in_stock ? d.common.none : '0'}</span>}
                      </td>
                      <td className="num text-end">{formatNumber(p.sold, locale)}</td>
                      <td className="space-x-1 whitespace-nowrap rtl:space-x-reverse">
                        <StatusPill status={p.is_active ? 'ok' : 'empty'} label={p.is_active ? d.products.stateActive : d.products.stateArchived} />
                        {p.is_featured && <StatusPill status="ordered" label={d.products.stateFeatured} />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
