import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getStoreConfig } from '@/lib/data/catalog'
import { getUser } from '@/lib/supabase/server'
import { pageMetadata } from '@/lib/seo'
import { availablePaymentMethods } from '@/lib/payments'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { OfflineNotice } from '@/components/ui/states'

export async function generateMetadata({ params }: PageProps<'/[locale]/checkout'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).checkout.title, path: '/checkout', noindex: true })
}

export default async function CheckoutPage({ params }: PageProps<'/[locale]/checkout'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const config = await getStoreConfig()
  const user = await getUser().catch(() => null)
  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      <h1 className="mb-10 font-display text-[length:var(--text-display-md)]">{dict.checkout.title}</h1>
      {!config ? <OfflineNotice dict={dict} /> : (
        <CheckoutForm
          orderTypes={config.order_types} zones={config.zones} methods={availablePaymentMethods(config.settings)}
          orders={config.settings.orders ?? null} userEmail={user?.email ?? null}
        />
      )}
    </div>
  )
}
