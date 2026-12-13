import Link from 'next/link'
import { notFound } from 'next/navigation'
import { MapPin, TriangleAlert } from 'lucide-react'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { displayPhone, formatDate, formatNumber } from '@/lib/format'
import { areaLabel, governorate, isInAmman } from '@/lib/jordan'
import { Empty, Kpi, PageHeader, Panel } from '@/components/admin/ui'

type Loc = { id: string; full_name: string | null; phone: string | null; governorate: string; area: string | null; street: string | null; updated_at: string }

/**
 * Delivery is switched off (orders are collected from the store); zones, order types and settings stay in the
 * database. This page says so, and shows where customers live — the groundwork for a delivery service later.
 */
export default async function DeliveryPage({ params }: PageProps<'/[locale]/admin/delivery'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'staff')
  const d = getAdminDictionary(locale)
  const t = d.delivery
  const rows = await rpc<Loc[]>('admin_customer_locations')
  const inside = rows.filter((r) => isInAmman(r.governorate)).length
  const counts = new Map<string, { label: string; n: number }>()
  for (const r of rows) {
    const g = governorate(r.governorate)
    const label = [areaLabel(r.governorate, r.area, locale), g?.[locale]].filter(Boolean).join(locale === 'ar' ? '، ' : ', ')
    const k = `${r.governorate}|${r.area ?? ''}`
    counts.set(k, { label, n: (counts.get(k)?.n ?? 0) + 1 })
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 8)
  const n = (x: number) => formatNumber(x, locale)

  return (
    <>
      <PageHeader title={d.delivery.title} />

      <section role="status" className="mb-8 flex flex-col items-center gap-3 rounded-[var(--radius-lg)] border-2 border-warning/50 bg-warning-soft px-6 py-10 text-center">
        <TriangleAlert size={56} strokeWidth={1.8} aria-hidden className="text-warning" />
        <p className="font-display text-4xl font-semibold text-warning md:text-5xl">{t.inactive}</p>
        <p className="max-w-xl text-sm text-ink-soft">{t.inactiveBody}</p>
      </section>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi label={t.withLocation} value={n(rows.length)} icon={MapPin} />
        <Kpi label={t.inAmman} value={n(inside)} />
        <Kpi label={t.outAmman} value={n(rows.length - inside)} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel title={t.locationsTitle} pad={false}>
          <p className="px-5 pt-4 text-sm text-muted">{t.locationsLede}</p>
          {rows.length === 0 ? <Empty text={t.noLocations} icon={MapPin} /> : (
            <div className="mt-3 overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{t.customer}</th><th>{t.phone}</th><th>{t.governorate}</th><th>{t.area}</th><th>{t.street}</th><th>{t.where}</th><th>{t.since}</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/${locale}/admin/customers/${r.id}`} className="font-medium hover:underline">{r.full_name || '—'}</Link></td>
                      <td className="num whitespace-nowrap" dir="ltr">{r.phone ? displayPhone(r.phone) : '—'}</td>
                      <td>{governorate(r.governorate)?.[locale] ?? r.governorate}</td>
                      <td>{areaLabel(r.governorate, r.area, locale) || '—'}</td>
                      <td>{r.street || '—'}</td>
                      <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${isInAmman(r.governorate) ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-muted'}`}>{isInAmman(r.governorate) ? t.inAmman : t.outAmman}</span></td>
                      <td className="num whitespace-nowrap text-muted">{formatDate(r.updated_at, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {top.length > 0 && (
          <Panel title={t.byArea}>
            <ol className="space-y-2 text-sm">
              {top.map((x) => (
                <li key={x.label} className="flex items-center justify-between gap-3"><span>{x.label}</span><span className="num font-semibold">{n(x.n)}</span></li>
              ))}
            </ol>
          </Panel>
        )}
      </div>
    </>
  )
}
