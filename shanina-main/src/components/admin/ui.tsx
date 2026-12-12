import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { Inbox } from 'lucide-react'

export function PageHeader({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </header>
  )
}

export function Panel({ title, action, children, className = '', pad = true, id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={`card overflow-hidden ${className}`} aria-label={typeof title === 'string' ? title : undefined}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          {title && <h2 className="text-[0.95rem] font-semibold">{title}</h2>}
          {action && <div className="text-sm">{action}</div>}
        </div>
      )}
      <div className={pad ? 'p-5' : ''}>{children}</div>
    </section>
  )
}

export function Kpi({ label, value, hint, icon: Icon, tone }: { label: string; value: string; hint?: string; icon?: LucideIcon; tone?: 'warn' }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-2 text-sm text-muted">
        <span>{label}</span>
        {Icon && <Icon size={16} aria-hidden className={tone === 'warn' ? 'text-warning' : 'opacity-60'} />}
      </div>
      <p className="num mt-3 whitespace-nowrap text-[1.6rem] font-semibold leading-none tracking-tight [font-variant-numeric:normal]">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  )
}

const STATUS_TONE: Record<string, string> = {
  new: 'bg-[#e6effa] text-[#1f4f87] dark:bg-[#1c3550] dark:text-[#9cc4f0]',
  confirmed: 'bg-[#eef3e2] text-[#4b5d16] dark:bg-[#2a3416] dark:text-[#c5d98d]',
  packed: 'bg-[#f6eedd] text-[#7a5414] dark:bg-[#3a2d12] dark:text-[#e8c47c]',
  shipped: 'bg-[#efe8f7] text-[#5a3a86] dark:bg-[#2f2440] dark:text-[#c9b2ea]',
  delivered: 'bg-success-soft text-success',
  cancelled: 'bg-danger-soft text-danger',
  returned: 'bg-surface-3 text-ink-soft',
  draft: 'bg-surface-3 text-ink-soft', ordered: 'bg-[#e6effa] text-[#1f4f87] dark:bg-[#1c3550] dark:text-[#9cc4f0]',
  partially_received: 'bg-[#f6eedd] text-[#7a5414] dark:bg-[#3a2d12] dark:text-[#e8c47c]', received: 'bg-success-soft text-success',
  pending: 'bg-warning-soft text-warning', paid: 'bg-success-soft text-success', failed: 'bg-danger-soft text-danger',
  refunded: 'bg-surface-3 text-ink-soft', partially_refunded: 'bg-surface-3 text-ink-soft', voided: 'bg-surface-3 text-ink-soft',
  completed: 'bg-success-soft text-success',
  ok: 'bg-success-soft text-success', expiring: 'bg-warning-soft text-warning', expiring_soon: 'bg-warning-soft text-warning',
  expires_today: 'bg-warning-soft text-warning', unsellable: 'bg-warning-soft text-warning', expired: 'bg-danger-soft text-danger', blocked: 'bg-danger-soft text-danger', empty: 'bg-surface-3 text-ink-soft',
}
export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ${STATUS_TONE[status] ?? 'bg-surface-3 text-ink-soft'}`}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />{label}
    </span>
  )
}

export function Empty({ text, icon: Icon = Inbox, action }: { text: string; icon?: LucideIcon; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center text-sm text-muted">
      <Icon size={26} aria-hidden className="opacity-50" />
      <p className="max-w-xs">{text}</p>
      {action && <Link className="btn btn-secondary btn-sm" href={action.href}>{action.label}</Link>}
    </div>
  )
}

export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav className="-mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-line px-1 scrollbar-none">
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? 'page' : undefined} scroll={false}
          className={`relative flex h-10 shrink-0 items-center gap-2 px-3 text-sm transition-colors ${t.active ? 'font-semibold text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand' : 'text-muted hover:text-ink'}`}>
          {t.label}
          {t.count != null && <span className="num rounded-full bg-surface-2 px-1.5 text-[0.7rem] text-ink-soft">{t.count}</span>}
        </Link>
      ))}
    </nav>
  )
}

export function Dl({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
      {rows.map(([k, v], i) => <div key={i} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
    </dl>
  )
}

export function Pager({ page, pages, hrefFor, labels }: { page: number; pages: number; hrefFor: (n: number) => string; labels: { prev: string; next: string } }) {
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
      <span className="num text-muted">{page} / {pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="btn btn-secondary btn-sm" href={hrefFor(page - 1)}>{labels.prev}</Link> : <button type="button" disabled className="btn btn-secondary btn-sm disabled:opacity-40">{labels.prev}</button>}
        {page < pages ? <Link className="btn btn-secondary btn-sm" href={hrefFor(page + 1)}>{labels.next}</Link> : <button type="button" disabled className="btn btn-secondary btn-sm disabled:opacity-40">{labels.next}</button>}
      </div>
    </div>
  )
}
