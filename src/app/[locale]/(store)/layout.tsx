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
import { Splash, splashInitScript } from '@/components/brand/splash'
import { SiteFooter } from '@/components/layout/site-footer'
import { WhatsAppButton } from '@/components/layout/whatsapp-button'
import type { StoreConfig } from '@/lib/types'

// Store pages are served from cache and rebuilt at most once a minute (the dashboard refreshes them at once
// on every save). Pages that read the visitor's session (account, checkout, track) stay per-request.
export const revalidate = 60

/** The smallest order any enabled way of ordering accepts, so the cart can say how far away it is. */
function lowestMinOrder(config: StoreConfig | null) {
  const zones = config?.zones ?? []
  const mins = (config?.order_types ?? []).map((t) => t.needs_address && zones.length > 0
    ? Math.min(...zones.map((z) => Math.max(Number(t.min_order) || 0, Number(z.min_order) || 0)))
    : Number(t.min_order) || 0)
  return mins.length > 0 ? Math.min(...mins) : 0
}

export default async function StoreLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const [config, categories] = await Promise.all([getStoreConfig(), getCategories().catch(() => [])])
  const settings = config?.settings ?? {}
  return (
    <CartProvider minOrder={lowestMinOrder(config)}>
      <script id="splash-init" dangerouslySetInnerHTML={{ __html: splashInitScript }} />
      <noscript><style>{'.splash{display:none!important}'}</style></noscript>
      <Splash />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[var(--z-toast)] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{dict.meta.skip}</a>
      <AnnouncementBar items={settings.announcements ?? []} />
      <SiteHeader brandName={brandName(settings, locale)} />
      <main id="main" className="pb-[var(--bottom-nav-h)] lg:pb-0">{children}</main>
      <SiteFooter locale={locale} dict={dict} settings={settings} categories={categories} />
      <BottomNav />
      <WhatsAppButton number={settings.contact?.whatsapp} dict={dict} />
      <CartDrawer />
    </CartProvider>
  )
}
