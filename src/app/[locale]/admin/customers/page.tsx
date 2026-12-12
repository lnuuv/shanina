import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { one, withParams } from '@/lib/admin/data'
import { displayPhone, formatDate, formatMoney, formatNumber } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Empty, PageHeader, Pager, Panel } from '@/components/admin/ui'
import { SearchBox } from '@/components/admin/controls'

type Res = { total: number; items: { id: string; full_name: string; phone: string; email: string | null; has_account: boolean; orders: number; spent: number; last_order: string | null; is_demo: boolean }[] }
const PER = 40

export default async function CustomersPage({ params, searchParams }: PageProps<'/[locale]/admin/customers'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  await requireRole(locale, 'staff')
  const d = getAdminDictionary(locale)
  const sp = await searchParams
  const page = Math.max(1, Number(one(sp.page)) || 1)
  const [res, config] = await Promise.all([rpc<Res>('admin_customers', { p: { q: one(sp.q), limit: PER, offset: (page - 1) * PER } }), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const base = `/${locale}/admin/customers`
  return (
    <>
      <PageHeader title={d.customers.title} subtitle={`${formatNumber(res.total, locale)}`} />
      <div className="mb-4 max-w-sm"><SearchBox placeholder={d.customers.searchPlaceholder} /></div>
      <Panel pad={false}>
        {res.items.length === 0 ? <Empty text={d.customers.empty} /> : (
          <div className="overflow-x-auto">
            <table className="atable">
              <thead><tr><th>{d.common.name}</th><th>{d.common.phone}</th><th>{d.customers.account}</th><th className="!text-end">{d.customers.orders}</th><th className="!text-end">{d.customers.spent}</th><th>{d.customers.lastOrder}</th></tr></thead>
              <tbody>
                {res.items.map((c) => (
                  <tr key={c.id}>
                    <td><Link href={`${base}/${c.id}`} className="font-medium hover:underline">{c.full_name}</Link>{c.is_demo && <span className="ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft">{d.common.demo}</span>}
                      {c.email && <span className="block text-xs text-muted">{c.email}</span>}</td>
                    <td className="num ltr whitespace-nowrap">{displayPhone(c.phone)}</td>
                    <td className="text-ink-soft">{c.has_account ? d.customers.account : d.customers.guest}</td>
                    <td className="num text-end">{formatNumber(c.orders, locale)}</td>
                    <td className="num text-end">{money(c.spent)}</td>
                    <td className="num">{c.last_order ? formatDate(c.last_order, locale) : d.common.none}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.ceil(res.total / PER)} hrefFor={(n) => withParams(base, sp, { page: n })} labels={{ prev: d.common.previous, next: d.common.next }} />
      </Panel>
    </>
  )
}
