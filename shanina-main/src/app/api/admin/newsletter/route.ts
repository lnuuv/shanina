import { createClient } from '@/lib/supabase/server'

/** CSV export of newsletter subscribers. Admin-only: admin_newsletter() checks the role inside the database. */
export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_newsletter')
  if (error) return new Response('Forbidden', { status: 403 })
  const rows = (data as { email: string; locale: string | null; created_at: string; unsubscribed_at: string | null }[]) ?? []
  // Quote every field; neutralise spreadsheet formulas (CSV injection).
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  const csv = ['email,locale,subscribed_at,unsubscribed_at', ...rows.map((r) => [r.email, r.locale, r.created_at, r.unsubscribed_at].map(cell).join(','))].join('\r\n')
  return new Response(`﻿${csv}\r\n`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="newsletter-subscribers.csv"', 'Cache-Control': 'no-store' },
  })
}
