import 'server-only'
import { createServiceClient, isServiceConfigured } from '@/lib/supabase/service'
import { clientIp } from '@/lib/request'
import type { PublicOrder } from '@/lib/types'

/** Server-side order lookup for the confirmation page (phone comes from the signed cookie). */
export async function lookupOrder(reference: string, phone: string): Promise<PublicOrder | null> {
  if (!isServiceConfigured()) return null
  const { data } = await createServiceClient().rpc('track_order', { p_reference: reference, p_phone: phone, p_client_ip: await clientIp() })
  return (data as PublicOrder) ?? null
}
