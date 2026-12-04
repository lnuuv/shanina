import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getCategories, getStoreConfig } from '@/lib/data/catalog'
import { brandName } from '@/lib/seo'
import { CartProvider } from '@/components/cart/cart-context'
import { CartDrawer } from '@/components/cart/cart-drawer'
import { AnnouncementBar } from '@/components/layout/announcement-bar'
import { SiteHeader } from '@/components/layout/site-header'
import { BottomNav } from '@/components/layout/bottom-nav'
import { SiteFooter } from '@/components/layout/site-footer'

export default async function StoreLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const [config, categories] = await Promise.all([getStoreConfig(), getCategories().catch(() => [])])
  const settings = config?.settings ?? {}
  return (
    <CartProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[var(--z-toast)] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{dict.meta.skip}</a>
      <AnnouncementBar items={settings.announcements ?? []} />
      <SiteHeader brandName={brandName(settings, locale)} />
      <main id="main" className="pb-[var(--bottom-nav-h)] md:pb-0">{children}</main>
      <SiteFooter locale={locale} dict={dict} settings={settings} categories={categories} />
      <BottomNav />
      <CartDrawer />
    </CartProvider>
  )
}
