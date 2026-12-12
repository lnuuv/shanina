import type { StoreSettings } from '@/lib/types'

export type PaymentMethod = 'cash' | 'online'

/**
 * Payment methods the storefront may offer. A method is shown only when it is enabled in the
 * store settings AND actually operational:
 *  - cash on delivery needs nothing else;
 *  - online payment additionally needs a payment-provider integration on the server. None is
 *    implemented in this codebase (no provider/credentials were supplied), so online payment is
 *    never offered even if the setting is switched on. See docs/DEPLOYMENT.md → Payments.
 */
export function onlinePaymentOperational(): boolean {
  return false
}

export function availablePaymentMethods(settings: StoreSettings | undefined): PaymentMethod[] {
  const out: PaymentMethod[] = []
  if (settings?.payment?.cash_enabled) out.push('cash')
  if (settings?.payment?.online_enabled && onlinePaymentOperational()) out.push('online')
  return out
}
