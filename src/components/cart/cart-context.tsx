'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useHydrated } from '@/lib/client-hooks'
import { quoteCart, type QuoteResult } from '@/app/actions/store'
import type { CartItem, Quote } from '@/lib/types'

const KEY = 'mad-cart-v1'
const MAX_QTY = 50

type AddInput = Omit<CartItem, 'key' | 'quantity'>
type Ctx = {
  items: CartItem[]
  count: number
  ready: boolean
  add: (item: AddInput, quantity?: number) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
  open: boolean
  setOpen: (v: boolean) => void
  quote: Quote | null
  quoteError: string | null
  quoting: boolean
  lastAdded: { name_en: string; name_ar: string; at: number } | null
  /** The lowest minimum order any way of ordering accepts (0 = none). */
  minOrder: number
}

const CartContext = createContext<Ctx | null>(null)
export const lineKey = (product: string, variant: string | null, options: string[], grams?: number | null) =>
  [product, variant ?? '-', [...options].sort().join('+') || '-', ...(grams ? [`${grams}g`] : [])].join('|')

/** What the server needs to price a line (never the browser's price). */
export const linePayload = ({ product_id, variant_id, option_ids, quantity, weight_grams }: CartItem) =>
  ({ product_id, variant_id, option_ids, quantity, ...(weight_grams ? { weight_grams } : {}) })

// --- tiny external store over localStorage (shared across tabs) ---
let memory: CartItem[] = []
const listeners = new Set<() => void>()
function load(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((i) => i && typeof i.product_id === 'string' && Number.isInteger(i.quantity)) : []
  } catch { return [] }
}
function save(next: CartItem[]) {
  memory = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode */ }
  listeners.forEach((l) => l())
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { memory = load(); cb() } }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage) }
}
let loaded = false
const getSnapshot = () => { if (!loaded) { memory = load(); loaded = true } return memory }
const EMPTY: CartItem[] = []
const getServerSnapshot = () => EMPTY

type QuoteState = { for: CartItem[]; quote: Quote | null; error: string | null }
const DESKTOP = '(min-width: 768px)'

export function CartProvider({ children, minOrder = 0 }: { children: React.ReactNode; minOrder?: number }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const ready = useHydrated()
  const [open, setOpenState] = useState(false)
  const [result, setResult] = useState<QuoteState | null>(null)
  const [lastAdded, setLastAdded] = useState<Ctx['lastAdded']>(null)

  // The drawer is a desktop surface; on mobile "open" requests are ignored (a toast links to /cart).
  const setOpen = useCallback((v: boolean) => setOpenState(v && window.matchMedia(DESKTOP).matches), [])

  // Server validation of the whole cart (prices, availability, stock) whenever it changes.
  // The answer is tagged with the cart it was computed for, so "quoting" is derived, not stored.
  useEffect(() => {
    if (!ready || items.length === 0) return
    let live = true
    const t = window.setTimeout(async () => {
      let res: QuoteResult
      try {
        res = await quoteCart({ items: items.map(linePayload) })
      } catch {
        res = { ok: false, error: 'generic' }
      }
      if (live) setResult(res.ok ? { for: items, quote: res.quote, error: null } : { for: items, quote: null, error: res.error })
    }, 250)
    return () => { live = false; window.clearTimeout(t) }
  }, [items, ready])

  const empty = items.length === 0
  const quote = empty ? null : result?.quote ?? null
  const quoteError = empty ? null : result?.error ?? null
  const quoting = ready && !empty && result?.for !== items

  const add = useCallback((item: AddInput, quantity = 1) => {
    const key = lineKey(item.product_id, item.variant_id, item.option_ids, item.weight_grams)
    const current = getSnapshot()
    const existing = current.find((i) => i.key === key)
    const next = existing
      ? current.map((i) => (i.key === key ? { ...i, ...item, key, quantity: Math.min(MAX_QTY, i.quantity + quantity) } : i))
      : [...current, { ...item, key, quantity: Math.min(MAX_QTY, quantity) }]
    save(next)
    setLastAdded({ name_en: item.name_en, name_ar: item.name_ar, at: Date.now() })
  }, [])

  const setQuantity = useCallback((key: string, quantity: number) => {
    const q = Math.max(0, Math.min(MAX_QTY, Math.round(quantity)))
    save(q === 0 ? getSnapshot().filter((i) => i.key !== key) : getSnapshot().map((i) => (i.key === key ? { ...i, quantity: q } : i)))
  }, [])
  const remove = useCallback((key: string) => save(getSnapshot().filter((i) => i.key !== key)), [])
  const clear = useCallback(() => save([]), [])

  const value = useMemo<Ctx>(() => ({
    items, count: items.reduce((n, i) => n + i.quantity, 0), ready, add, setQuantity, remove, clear,
    open, setOpen, quote, quoteError, quoting, lastAdded, minOrder,
  }), [items, ready, add, setQuantity, remove, clear, open, setOpen, quote, quoteError, quoting, lastAdded, minOrder])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const v = useContext(CartContext)
  if (!v) throw new Error('useCart outside CartProvider')
  return v
}

/** Matches a cart item to its server-validated quote line (same order as sent). */
export function quoteLineFor(quote: Quote | null, items: CartItem[], key: string) {
  if (!quote) return null
  const idx = items.findIndex((i) => i.key === key)
  return idx >= 0 ? quote.lines.find((l) => l.index === idx) ?? null : null
}
