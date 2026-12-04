'use client'
import { useEffect, useId, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Loader2, RefreshCw, Search, X } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import type { Op } from '@/app/actions/admin'
import { getBrowserClient } from '@/lib/supabase/browser'
import { realtimeEnabled } from '@/lib/env'

/** Native <dialog> (focus trap, Esc, backdrop) with a trigger. Optionally controlled via open/onOpenChange. */
export function Dialog({ trigger, title, children, drawer = false, open: controlled, onOpenChange }: {
  trigger?: (open: () => void) => React.ReactNode; title: string; children: (close: () => void) => React.ReactNode; drawer?: boolean
  open?: boolean; onOpenChange?: (v: boolean) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { d } = useAdmin()
  const [internal, setInternal] = useState(false)
  const shown = controlled ?? internal
  const setShown = (v: boolean) => { if (controlled === undefined) setInternal(v); onOpenChange?.(v) }
  const open = () => setShown(true)
  const close = () => setShown(false)
  // Content mounts with `shown`; the element itself is opened/closed after commit (DOM calls only).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (shown && !el.open) el.showModal()
    if (!shown && el.open) el.close()
  }, [shown])
  const id = useId()
  return (
    <>
      {trigger?.(open)}
      <dialog ref={ref} aria-labelledby={id} className={drawer ? 'a-drawer' : 'a-dialog'}
        onClose={() => { if (shown) close() }} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
        {shown && (
          <div className="flex max-h-[inherit] flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 id={id} className="text-lg font-semibold">{title}</h2>
              <button type="button" onClick={close} className="icon-btn h-9 w-9" aria-label={d.common.close}><X size={18} aria-hidden /></button>
            </div>
            <div className="overflow-y-auto p-5">{children(close)}</div>
          </div>
        )}
      </dialog>
    </>
  )
}

/** One-click write with optional confirmation. */
export function ActionButton({ op, args, children, confirm, className = 'btn btn-secondary btn-sm', success, onDone, disabled }: {
  op: Op; args: Record<string, unknown>; children: React.ReactNode; confirm?: string; className?: string; success?: string | false
  onDone?: (data: unknown) => void; disabled?: boolean
}) {
  const { run, busy } = useMutation()
  const { d } = useAdmin()
  return (
    <button type="button" className={className} disabled={busy || disabled}
      onClick={async () => {
        if (confirm && !window.confirm(`${confirm}\n${d.common.areYouSure}`)) return
        const res = await run(op, args, { success })
        if (res) onDone?.(res.data)
      }}>
      {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}{children}
    </button>
  )
}

/** URL-driven filters: every change replaces the query string, the server re-renders. */
export function useQueryState() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, start] = useTransition()
  const set = (patch: Record<string, string | null | undefined>, keepPage = false) => {
    const next = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k) }
    if (!keepPage) next.delete('page')
    start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, { scroll: false }))
  }
  return { params, set, pending }
}

export function SearchBox({ placeholder, param = 'q' }: { placeholder: string; param?: string }) {
  const { params, set, pending } = useQueryState()
  const [v, setV] = useState(params.get(param) ?? '')
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const t = window.setTimeout(() => set({ [param]: v.trim() || null }), 300)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v])
  return (
    <label className="relative block min-w-[220px] flex-1 sm:max-w-sm">
      <span className="sr-only">{placeholder}</span>
      {pending ? <Loader2 size={16} aria-hidden className="absolute start-3 top-1/2 -translate-y-1/2 animate-spin text-muted" />
        : <Search size={16} aria-hidden className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />}
      <input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="input a-input !ps-9" />
    </label>
  )
}

/** URL-backed select; always starts with "<label>: All" so the empty state is explicit. */
export function SelectFilter({ param, options, label }: { param: string; options: { value: string; label: string }[]; label: string }) {
  const { params, set } = useQueryState()
  const { d } = useAdmin()
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <select className="input a-input !pe-9" value={params.get(param) ?? ''} onChange={(e) => set({ [param]: e.target.value || null })} aria-label={label}>
        <option value="">{label}: {d.all}</option>
        {options.filter((o) => o.value !== '').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

export function DateFilter({ param, label, fallback }: { param: string; label: string; fallback?: string }) {
  const { params, set } = useQueryState()
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span>{label}</span>
      <input type="date" className="input a-input num w-[9.5rem]" value={params.get(param) ?? fallback ?? ''} onChange={(e) => set({ [param]: e.target.value || null })} />
    </label>
  )
}

/** Keeps a live view fresh: refreshes server data every `ms` while the tab is visible. */
/**
 * Keeps a dashboard view current. With `realtime`, Supabase Realtime pushes row changes (RLS
 * applies: only team members receive order events) and polling drops to a slow safety net.
 * Without realtime (disabled, unavailable or not yet connected) it polls every `ms`.
 */
export function AutoRefresh({ ms = 20000, realtime }: { ms?: number; realtime?: 'orders' }) {
  const router = useRouter()
  const { d } = useAdmin()
  const [, start] = useTransition()
  const [at, setAt] = useState<Date | null>(null)
  const [live, setLive] = useState(false)
  const interval = live ? Math.max(ms, 120000) : ms

  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') start(() => { router.refresh(); setAt(new Date()) }) }
    const id = window.setInterval(tick, interval)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [interval, router])

  useEffect(() => {
    if (!realtime || !realtimeEnabled()) return
    const supabase = getBrowserClient()
    let timer: number | undefined
    // Bursts (an order plus its items, history and payment) collapse into one refresh.
    const changed = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => start(() => { router.refresh(); setAt(new Date()) }), 400)
    }
    const channel = supabase.channel(`admin-${realtime}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: realtime }, changed)
      .subscribe((status: string) => setLive(status === 'SUBSCRIBED'))
    return () => { window.clearTimeout(timer); setLive(false); void supabase.removeChannel(channel) }
  }, [realtime, router])

  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted" title={at ? at.toLocaleTimeString() : undefined}>
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex h-2 w-2 rounded-full bg-success" /></span>
      <span aria-live="polite">{live ? d.common.live : d.common.updatedLive}</span>
      <button type="button" onClick={() => start(() => { router.refresh(); setAt(new Date()) })} className="icon-btn h-7 w-7" aria-label={d.common.refresh}><RefreshCw size={13} aria-hidden /></button>
    </span>
  )
}

export function PrintButton() {
  const { d } = useAdmin()
  return <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>{d.common.print}</button>
}
