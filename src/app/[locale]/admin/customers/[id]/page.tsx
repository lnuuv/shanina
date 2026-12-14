import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { isLocale, pick } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, RpcError } from '@/lib/admin/rpc'
import { getStatuses } from '@/lib/admin/data'
import { displayPhone, formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { getStoreConfig } from '@/lib/data/catalog'
import { Dl, Empty, Kpi, PageHeader, Panel, StatusPill } from '@/components/admin/ui'
import { ActionButton } from '@/components/admin/controls'

type Customer = { id: string; full_name: string; phone: string; email: string | null; user_id: string | null; created_at: string; is_demo: boolean; anonymized_at?: string | null
  stats: { orders: number; cancelled: number; spent: number; unpaid: number; average: number; first_order: string | null; last_order: string | null }
  orders: { id: string; reference: string; status: string; total: number; returned_total: number; created_at: string; items: number }[]
  addresses: { id: string; label: string | null; area: string | null; city: string | null; line1: string | null; is_default: boolean }[]
  recent_addresses: { area: string | null; address: string | null }[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function CustomerPage({ params }: PageProps<'/[locale]/admin/customers/[id]'>) {
  const { locale, id } = await params
  if (!isLocale(locale) || !UUID.test(id)) notFound()
  const s = await requireRole(locale, 'staff')
  const d = getAdminDictionary(locale)
  let c: Customer
  try { c = await rpc<Customer>('admin_customer', { p_id: id }) } catch (e) {
    if (e instanceof RpcError && e.key !== 'forbidden') notFound()
    throw e
  }
  const [statuses, config] = await Promise.all([getStatuses(), getStoreConfig()])
  const money = (n: number) => formatMoney(n, locale, config?.settings.currency)
  const statusName = Object.fromEntries(statuses.map((x) => [x.key, pick(x, 'name', locale)]))
  const Back = locale === 'ar' ? ArrowRight : ArrowLeft
  const anonymized = c.phone.startsWith('deleted:')
  const sep = locale === 'ar' ? '، ' : ', '

  return (
    <>
      <Link href={`/${locale}/admin/customers`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><Back size={15} aria-hidden /> {d.customers.title}</Link>
      <PageHeader title={c.full_name} subtitle={c.user_id ? d.customers.account : d.customers.guest}
        actions={s.can.admin && !anonymized ? <ActionButton op="anonymizeCustomer" args={{ p_customer_id: c.id }} confirm={`${d.customers.anonymize}\n${d.customers.anonymizeHint}\n${d.common.irreversible}`} className="btn btn-ghost btn-sm text-danger">{d.customers.anonymize}</ActionButton> : undefined} />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label={d.customers.orders} value={formatNumber(c.stats.orders, locale)} hint={c.stats.cancelled ? `${d.orders.cancelled}: ${c.stats.cancelled}` : undefined} />
        <Kpi label={d.customers.spent} value={money(c.stats.spent)} hint={c.stats.unpaid > 0 ? `${d.customers.unpaid}: ${money(c.stats.unpaid)}` : undefined} />
        <Kpi label={d.customers.average} value={money(c.stats.average)} />
        <Kpi label={d.customers.first} value={c.stats.first_order ? formatDate(c.stats.first_order, locale) : d.common.none} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={d.customers.orders} pad={false}>
          {c.orders.length === 0 ? <Empty text={d.orders.empty} /> : (
            <div className="overflow-x-auto">
              <table className="atable">
                <thead><tr><th>{d.orders.reference}</th><th>{d.common.status}</th><th className="!text-end">{d.common.items}</th><th className="!text-end">{d.common.total}</th><th>{d.orders.placed}</th></tr></thead>
                <tbody>
                  {c.orders.map((o) => (
                    <tr key={o.id}>
                      <td><Link href={`/${locale}/admin/orders/${o.id}`} className="num font-medium hover:underline">{o.reference}</Link></td>
                      <td><StatusPill status={o.status} label={statusName[o.status] ?? o.status} /></td>
                      <td className="num text-end">{formatNumber(o.items, locale)}</td>
                      <td className="num text-end">{money(o.total)}{o.returned_total > 0 && <span className="block text-xs text-warning">− {money(o.returned_total)}</span>}</td>
                      <td className="num text-muted">{formatDateTime(o.created_at, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <div className="space-y-6">
          <Panel title={d.orders.customer}>
            <Dl rows={[
              [d.common.phone, anonymized ? d.common.none : <a key="p" href={`tel:${c.phone}`} className="num ltr hover:underline">{displayPhone(c.phone)}</a>],
              [d.common.email, c.email ?? d.common.none],
              [d.common.created, <span key="c" className="num">{formatDate(c.created_at, locale)}</span>],
            ]} />
          </Panel>
          <Panel title={d.customers.addresses}>
            {c.addresses.length === 0 && c.recent_addresses.length === 0 ? <p className="text-sm text-muted">{d.common.none}</p> : (
              <ul className="space-y-2 text-sm">
                {c.addresses.map((a) => <li key={a.id}>{[a.label, a.line1, a.area, a.city].filter(Boolean).join(sep)}</li>)}
                {c.recent_addresses.map((a, i) => <li key={i} className="text-ink-soft">{[a.area, a.address].filter(Boolean).join(sep)}</li>)}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}
