import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

export type StatusRow = { key: string; name_en: string; name_ar: string; sort_order: number; is_final: boolean; is_cancelled: boolean }

export const getStatuses = cache(async (): Promise<StatusRow[]> => {
  const supabase = await createClient()
  const { data } = await supabase.from('order_statuses').select('key,name_en,name_ar,sort_order,is_final,is_cancelled').order('sort_order')
  return (data ?? []) as StatusRow[]
})

/** Builds a same-page href with patched query params (server components). */
export function withParams(base: string, sp: Record<string, string | string[] | undefined>, patch: Record<string, string | number | null>) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) { const one = Array.isArray(v) ? v[0] : v; if (one) q.set(k, one) }
  for (const [k, v] of Object.entries(patch)) { if (v == null || v === '' || v === 1 && k === 'page') q.delete(k); else q.set(k, String(v)) }
  const s = q.toString()
  return s ? `${base}?${s}` : base
}

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined
