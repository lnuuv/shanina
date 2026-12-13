'use client'
import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAdmin } from './provider'
import { useMutation } from './use-mutation'
import { pick } from '@/lib/i18n/config'
import { formatDateTime, formatMoney } from '@/lib/format'

type Next = { key: string; name_en: string; name_ar: string }

export function StatusChanger({ orderId, next }: { orderId: string; next: Next[] }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const [note, setNote] = useState('')
  const [target, setTarget] = useState<string | null>(null)
  if (!next.length) return <p className="text-sm text-muted">{d.orders.noNext}</p>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {next.map((s) => (
          <button key={s.key} type="button" disabled={busy}
            className={`btn btn-sm ${s.key === 'cancelled' ? 'btn-ghost text-danger' : 'btn-primary'}`}
            onClick={async () => {
              if (s.key === 'cancelled' && !window.confirm(`${pick(s, 'name', locale)} — ${d.common.areYouSure}`)) return
              setTarget(s.key)
              const ok = await run('changeOrderStatus', { p_order_id: orderId, p_status: s.key, p_note: note.trim() || null })
              if (ok) setNote('')
              setTarget(null)
            }}>
            {busy && target === s.key && <Loader2 size={14} className="animate-spin" aria-hidden />}
            {d.orders.moveTo} {pick(s, 'name', locale)}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="a-label">{d.orders.statusNote}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="input a-input" />
      </label>
    </div>
  )
}

type Note = { id: string; body: string; created_at: string; author: string | null }

/**
 * Internal notes with optimistic UI: a new note appears in the list at once (marked "saving"), is removed again
 * if the server refuses it (the text goes back into the box), and is replaced by the saved note when the page refreshes.
 */
export function OrderNotes({ orderId, notes }: { orderId: string; notes: Note[] }) {
  const { d, locale } = useAdmin()
  const { run, busy } = useMutation()
  const [body, setBody] = useState('')
  const [pending, setPending] = useState<Note[]>([])
  const [synced, setSynced] = useState(notes)
  // when the server's list arrives, the saved notes replace their 'saving' copies
  if (notes !== synced) { setSynced(notes); setPending(pending.filter((p) => !notes.some((n) => n.body === p.body))) }
  const shown = [...pending, ...notes]
  return (
    <>
      <form className="space-y-2" onSubmit={async (e) => {
        e.preventDefault()
        const text = body.trim()
        if (!text) return
        const temp: Note = { id: `pending-${crypto.randomUUID()}`, body: text, created_at: new Date().toISOString(), author: null }
        setPending((p) => [temp, ...p])
        setBody('')
        if (!(await run('addOrderNote', { p_order_id: orderId, p_body: text }))) {
          setPending((p) => p.filter((n) => n.id !== temp.id))
          setBody(text)
        }
      }}>
        <label className="sr-only" htmlFor="note-body">{d.orders.addNote}</label>
        <textarea id="note-body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000} className="input a-input min-h-20 py-2" placeholder={d.orders.internalHint} />
        <button className="btn btn-secondary btn-sm" disabled={busy || !body.trim()}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.orders.addNote}</button>
      </form>
      {shown.length > 0 && (
        <ul className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
          {shown.map((n) => {
            const saving = n.id.startsWith('pending-')
            return (
              <li key={n.id} className={saving ? 'opacity-60' : undefined} aria-busy={saving || undefined}>
                <p className="whitespace-pre-wrap">{n.body}</p>
                <p className="mt-1 text-xs text-muted">{saving ? d.common.saving : <>{n.author ?? '—'} · <span className="num">{formatDateTime(n.created_at, locale)}</span></>}</p>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

type Item = { id: string; name_en: string; name_ar: string; variant_name_en: string | null; variant_name_ar: string | null; quantity: number; returned_quantity: number; unit_price: number }

export function ReturnForm({ orderId, items }: { orderId: string; items: Item[] }) {
  const { d, locale, currency } = useAdmin()
  const { run, busy } = useMutation()
  const [qty, setQty] = useState<Record<string, number>>({})
  const [cond, setCond] = useState<Record<string, 'resellable' | 'damaged'>>({})
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState('')
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const lines = items.filter((i) => i.quantity - i.returned_quantity > 0)
  const value = useMemo(() => lines.reduce((s, i) => s + (qty[i.id] ?? 0) * i.unit_price, 0), [lines, qty])
  const selected = Object.values(qty).some((n) => n > 0)
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault()
      const payload = {
        order_id: orderId, client_request_id: requestId, reason: reason.trim(),
        items: lines.filter((i) => (qty[i.id] ?? 0) > 0).map((i) => ({ order_item_id: i.id, quantity: qty[i.id], condition: cond[i.id] ?? 'resellable' })),
        ...(refund.trim() ? { refund_amount: Number(refund) } : {}),
      }
      if (await run('processReturn', { payload })) { setQty({}); setReason(''); setRefund(''); setRequestId(crypto.randomUUID()) }
    }}>
      <p className="text-sm text-muted">{d.orders.returnHint}</p>
      <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-line">
        <table className="atable">
          <thead><tr><th>{d.common.items}</th><th>{d.orders.returnQty}</th><th>{d.orders.condition}</th></tr></thead>
          <tbody>
            {lines.map((i) => {
              const max = i.quantity - i.returned_quantity
              return (
                <tr key={i.id}>
                  <td>{pick(i, 'name', locale)}{i.variant_name_en ? ` · ${pick(i, 'variant_name', locale)}` : ''}<span className="num block text-xs text-muted">≤ {max}</span></td>
                  <td><input type="number" min={0} max={max} step={1} value={qty[i.id] ?? 0} aria-label={`${d.orders.returnQty}: ${pick(i, 'name', locale)}`}
                    onChange={(e) => setQty((q) => ({ ...q, [i.id]: Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))) }))} className="input a-input num w-20" /></td>
                  <td><select value={cond[i.id] ?? 'resellable'} onChange={(e) => setCond((c) => ({ ...c, [i.id]: e.target.value as 'resellable' }))} className="input a-input" aria-label={d.orders.condition}>
                    <option value="resellable">{d.orders.resellable}</option><option value="damaged">{d.orders.damaged}</option></select></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="a-label">{d.common.reason}</span><input required minLength={2} value={reason} onChange={(e) => setReason(e.target.value)} className="input a-input" /></label>
        <label><span className="a-label">{d.orders.refundAmount} ({d.common.optional})</span>
          <input type="number" min={0} step="0.001" value={refund} onChange={(e) => setRefund(e.target.value)} placeholder={formatMoney(value, locale, currency)} className="input a-input num" />
          <span className="mt-1 block text-xs text-muted">{d.orders.refundHint}</span></label>
      </div>
      <button className="btn btn-primary btn-sm" disabled={busy || !selected || reason.trim().length < 2}>
        {busy && <Loader2 size={14} className="animate-spin" aria-hidden />}{d.orders.processReturn}
      </button>
    </form>
  )
}

export function RefundButtons({ refundId }: { refundId: string }) {
  const { d } = useAdmin()
  const { run, busy } = useMutation()
  const [ref, setRef] = useState('')
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={d.orders.refundRef} className="input a-input !min-h-8 w-40 text-xs" aria-label={d.orders.refundRef} />
      <button type="button" disabled={busy} className="btn btn-primary btn-sm" onClick={() => run('completeRefund', { p_refund_id: refundId, p_status: 'completed', p_reference: ref || null })}>{d.orders.completeRefund}</button>
      <button type="button" disabled={busy} className="btn btn-ghost btn-sm" onClick={() => run('completeRefund', { p_refund_id: refundId, p_status: 'failed', p_reference: ref || null })}>{d.orders.failRefund}</button>
    </div>
  )
}
