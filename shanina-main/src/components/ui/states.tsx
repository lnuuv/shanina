import Link from 'next/link'
import { PlugZap, SearchX } from 'lucide-react'
import type { Dictionary } from '@/lib/i18n'

export function OfflineNotice({ dict }: { dict: Dictionary }) {
  return (
    <div className="mx-auto max-w-xl rounded-[var(--radius-xl)] border border-dashed border-line-strong p-10 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted"><PlugZap size={24} aria-hidden /></span>
      <h2 className="mt-5 font-display text-2xl">{dict.states.offline}</h2>
      <p className="mt-2 text-ink-soft">{dict.states.offlineHint}</p>
    </div>
  )
}

export function EmptyState({ title, hint, action, icon: Icon = SearchX }: { title: string; hint?: string; action?: { href: string; label: string }; icon?: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted"><Icon size={26} aria-hidden /></span>
      <h2 className="mt-5 font-display text-2xl">{title}</h2>
      {hint && <p className="mt-2 text-ink-soft">{hint}</p>}
      {action && <Link href={action.href} className="btn btn-secondary mt-6">{action.label}</Link>}
    </div>
  )
}
