import { NextResponse } from 'next/server'
import { onlinePaymentOperational } from '@/lib/payments'

/**
 * Online-payment webhook endpoint.
 *
 * No payment provider was supplied for this project, so online payment is not offered anywhere
 * and this endpoint refuses every call. When a provider is chosen, implement here:
 *   1. verify the provider signature with PAYMENT_WEBHOOK_SECRET (raw body, constant-time compare);
 *   2. call public.settle_payment(reference, transaction_ref, 'paid' | 'failed', amount, reason, payload)
 *      with the service-role client — the database checks amount, idempotency and order state;
 *   3. return 2xx only after the database call succeeds.
 */
export async function POST() {
  if (!onlinePaymentOperational()) {
    return NextResponse.json({ error: 'online_payments_not_configured' }, { status: 501 })
  }
  return NextResponse.json({ error: 'not_implemented' }, { status: 501 })
}
