import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { requireRole } from '@/lib/admin/session'
import { rpc, rpcOrNull } from '@/lib/admin/rpc'
import { isServiceConfigured } from '@/lib/supabase/service'
import { formatDateTime } from '@/lib/format'
import { Empty, PageHeader, Panel } from '@/components/admin/ui'
import { ShieldAlert } from 'lucide-react'
import { AddMember, MemberActions, RoleEditor } from '@/components/admin/team'

type Member = { user_id: string; email: string; full_name: string | null; roles: ('admin' | 'staff' | 'warehouse')[]; created_at: string; last_sign_in_at: string | null }
type SecurityEvent = { id: number; created_at: string; kind: string; severity: 'info' | 'warn' | 'high'; ip: string | null; email: string | null; user: string | null; detail: Record<string, unknown> }
type Security = { events: SecurityEvent[]; last24h: Record<string, number>; high24h: number; top_ips: { ip: string; n: number }[] }
type Audit = { id: number; table_name: string; record_id: string | null; action: string; changed_at: string; by: string | null }

export default async function TeamPage({ params }: PageProps<'/[locale]/admin/settings/team'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const s = await requireRole(locale, 'admin')
  const d = getAdminDictionary(locale)
  const [staff, audit, security] = await Promise.all([
    rpc<Member[]>('admin_staff'), rpc<Audit[]>('admin_audit_log', { p: {} }), rpcOrNull<Security>('admin_security_events', { p: {} }),
  ])
  const sec = d.team.security
  const sevClass = { info: 'bg-surface-3 text-ink-soft', warn: 'bg-warning-soft text-warning', high: 'bg-danger-soft text-danger' } as const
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
      {security && (
        <Panel title={sec.title} pad={false} className="mt-6 scroll-mt-20" id="security">
          <div className="space-y-3 border-b border-line px-5 py-4 text-sm">
            <p className="text-ink-soft">{sec.hint}</p>
            <p className={`flex items-center gap-2 font-medium ${security.high24h > 0 ? 'text-danger' : 'text-ink-soft'}`}>
              <ShieldAlert size={16} aria-hidden />
              {security.high24h > 0 ? <>{sec.high24h}: <span className="num">{security.high24h}</span></> : sec.none24h}
            </p>
            {Object.keys(security.last24h).length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {Object.entries(security.last24h).map(([k, n]) => (
                  <li key={k} className="rounded bg-surface-3 px-2 py-0.5 text-xs">{(sec.kinds as Record<string, string>)[k] ?? k}: <span className="num">{n}</span></li>
                ))}
              </ul>
            )}
            {security.top_ips.length > 0 && (
              <p className="text-xs text-muted">{sec.topIps}: {security.top_ips.map((t) => <span key={t.ip} className="num me-3" dir="ltr">{t.ip} ({t.n})</span>)}</p>
            )}
          </div>
          {security.events.length === 0 ? <Empty text={sec.empty} /> : (
            <div className="max-h-[28rem] overflow-auto" tabIndex={0} role="region" aria-label={sec.title}>
              <table className="atable">
                <thead><tr><th>{d.common.date}</th><th>{sec.kind}</th><th>{sec.who}</th><th>{sec.ip}</th></tr></thead>
                <tbody>
                  {security.events.map((e) => (
                    <tr key={e.id}>
                      <td className="num whitespace-nowrap text-xs text-muted">{formatDateTime(e.created_at, locale)}</td>
                      <td className="text-xs">
                        <span className={`me-2 rounded px-1.5 py-0.5 text-[0.7rem] ${sevClass[e.severity]}`}>{sec.severity[e.severity]}</span>
                        {(sec.kinds as Record<string, string>)[e.kind] ?? e.kind}
                      </td>
                      <td className="text-xs break-all">{e.user ?? e.email ?? '—'}</td>
                      <td className="num text-xs" dir="ltr">{e.ip ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  )
}
