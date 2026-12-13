import { NextResponse } from 'next/server'
import { databaseReachable } from '@/lib/data/catalog'
import { isServiceConfigured } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

/** Liveness + configuration check for uptime monitors. Reveals no secrets. */
export async function GET() {
  const db = await databaseReachable()
  return NextResponse.json({ ok: db, database: db, server_key: isServiceConfigured() }, { status: db ? 200 : 503, headers: { 'cache-control': 'no-store' } })
}
