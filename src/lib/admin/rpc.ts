import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { dbErrorKey } from '@/lib/request'

export class RpcError extends Error {
  constructor(public key: string) { super(key) }
}

/** Calls a database function as the signed-in team member (their role is checked in SQL). */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new RpcError(dbErrorKey(error))
  return data as T
}

/** Same, but returns null instead of throwing (for optional panels). */
export async function rpcOrNull<T>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  try { return await rpc<T>(fn, args) } catch { return null }
}
