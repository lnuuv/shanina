import { notFound } from 'next/navigation'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { DiscountDialog, type Discount } from '@/components/admin/promotions'

export default async function PromotionsPage({ params }: PageProps<'/[locale]/admin/promotions'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const [rows, config] = await Promise.all([rpc<Discount[]>('admin_discounts'), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  return (
    <>
      <PageHeader title={d.promotions.title} subtitle={d.promotions.subtitle} actions={<DiscountDialog />} />
      <Panel pad={false}>
        {rows.length === 0 ? <Empty text={d.promotions.empty} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.code}</th><th className="!text-end">{d.common.value}</th><th className="!text-end">{d.promotions.minOrder}</th><th>{d.promotions.starts} → {d.promotions.expires}</th><th className="!text-end">{d.promotions.used}</th><th>{d.common.status}</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><span className="num font-mono font-semibold">{r.code}</span>
                      {r.is_public && (r.promo_title_en || r.promo_title_ar) && <span className="block max-w-[16rem] truncate text-xs text-muted">{pick({ name_en: r.promo_title_en ?? '', name_ar: r.promo_title_ar ?? r.promo_title_en ?? '' }, 'name', locale)}</span>}</td>
                    <td className="num text-end">{r.type === 'percent' ? `${formatNumber(r.value, locale, 2).replace(/\.00$/, '')}%` : money(r.value)}</td>
                    <td className="num text-end">{r.min_order > 0 ? money(r.min_order) : d.common.none}</td>
                    <td className="num text-xs text-muted">{r.starts_at ? formatDateTime(r.starts_at, locale) : '…'} → {r.expires_at ? formatDateTime(r.expires_at, locale) : '…'}</td>
                    <td className="num text-end">{formatNumber(r.used_count, locale)}{r.max_uses ? ` / ${formatNumber(r.max_uses, locale)}` : ''}</td>
                    <td className="space-x-1 whitespace-nowrap rtl:space-x-reverse">
                      <StatusPill status={r.live ? 'ok' : 'empty'} label={r.live ? d.promotions.live : d.promotions.notLive} />
                      {r.is_public && <StatusPill status="ordered" label={d.promotions.public} />}
                    </td>
                    <td className="text-end"><DiscountDialog discount={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
