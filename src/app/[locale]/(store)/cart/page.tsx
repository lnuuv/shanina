import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { pageMetadata } from '@/lib/seo'
import { CartView } from '@/components/cart/cart-view'

export async function generateMetadata({ params }: PageProps<'/[locale]/cart'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).cart.title, path: '/cart', noindex: true })
}

export default async function CartPage({ params }: PageProps<'/[locale]/cart'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      <h1 className="mb-8 font-display text-[length:var(--text-display-md)]">{dict.cart.title}</h1>
      <CartView />
    </div>
  )
}
