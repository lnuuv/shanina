import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc } from '@/lib/admin/rpc'
import { isServiceConfigured } from '@/lib/supabase/service'
import { formatDateTime } from '@/lib/format'
import { Empty, PageHeader, Panel } from '@/components/admin/ui'
import { AddMember, MemberActions, RoleEditor } from '@/components/admin/team'

type Member = { user_id: string; email: string; full_name: string | null; roles: ('admin' | 'staff' | 'warehouse')[]; created_at: string; last_sign_in_at: string | null }
type Audit = { id: number; table_name: string; record_id: string | null; action: string; changed_at: string; by: string | null }

export default async function TeamPage({ params }: PageProps<'/[locale]/admin/settings/team'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const s = await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const [staff, audit] = await Promise.all([rpc<Member[]>('admin_staff'), rpc<Audit[]>('admin_audit_log', { p: {} })])
  return (
    <>
      <PageHeader title={d.team.title} subtitle={d.team.subtitle} actions={<AddMember serviceReady={isServiceConfigured()} />} />
      <Panel pad={false}>
        <ul className="divide-y divide-line">
          {staff.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0">
                <p className="font-medium">{m.full_name || m.email}{m.user_id === s.userId && <span className="ms-2 rounded bg-surface-3 px-1.5 text-xs text-ink-soft">{d.team.you}</span>}</p>
                <p className="truncate text-xs text-muted">{m.email} · {d.team.lastSignIn}: <span className="num">{m.last_sign_in_at ? formatDateTime(m.last_sign_in_at, locale) : d.team.never}</span></p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <RoleEditor userId={m.user_id} roles={m.roles ?? []} self={m.user_id === s.userId} />
                {m.user_id !== s.userId && <MemberActions userId={m.user_id} name={m.full_name || m.email} serviceReady={isServiceConfigured()} />}
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={d.team.activity} pad={false} className="mt-6">
        {audit.length === 0 ? <Empty text={d.common.empty} /> : (
          <div className="max-h-[28rem] overflow-auto" tabIndex={0} role="region" aria-label={d.team.activity}>
            <table className="atable">
              <thead><tr><th>{d.common.date}</th><th>{d.team.table}</th><th>{d.team.action}</th><th>{d.team.by}</th></tr></thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id}>
                    <td className="num whitespace-nowrap text-xs text-muted">{formatDateTime(a.changed_at, locale)}</td>
                    <td className="text-xs" title={a.table_name}>{(d.team.tables as Record<string, string>)[a.table_name] ?? a.table_name}</td>
                    <td className="text-xs">{(d.team.actions as Record<string, string>)[a.action] ?? a.action}</td>
                    <td className="text-xs">{a.by ?? d.orders.systemChange}</td>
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
