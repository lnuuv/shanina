'use client'
import { usePathname } from 'next/navigation'
import { Home, Info, LayoutGrid, MessageCircle, MoreHorizontal, PackageSearch, ShoppingBag, ShoppingCart } from 'lucide-react'
import { useCart } from '@/components/cart/cart-context'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'
import { LiquidGlassTabBar, type GlassTabItem } from '@/components/ui/liquid-glass-tab-bar'

/**
 * Primary navigation for phones and tablets (below lg, where the header bar is hidden):
 * Home · Shop · Categories · Track · About · Contact · Cart · More — as a Liquid Glass dock.
 * Phones show icons with the active item's name; tablets (md–lg) have room for every name.
 */
export function BottomNav() {
  const { locale, dict } = useLocale()
  const { count, ready } = useCart()
  const pathname = usePathname() || ''
  const defs = [
    { key: 'home', path: '/', label: dict.nav.home, icon: Home, exact: true },
    { key: 'shop', path: '/shop', label: dict.nav.shop, icon: ShoppingBag },
    { key: 'categories', path: '/categories', label: dict.nav.categories, icon: LayoutGrid },
    { key: 'track', path: '/track', label: dict.nav.track, icon: PackageSearch },
    { key: 'about', path: '/about', label: dict.nav.about, icon: Info },
    { key: 'contact', path: '/contact', label: dict.nav.contact, icon: MessageCircle },
    { key: 'cart', path: '/cart', label: dict.nav.cart, icon: ShoppingCart, badge: ready ? count : 0 },
    { key: 'more', path: '/more', label: dict.nav.more, icon: MoreHorizontal },
  ]
  const items: GlassTabItem[] = defs.map(({ key, path, label, icon, exact, badge }) => {
    const target = href(locale, path)
    return { key, href: target, label, icon, badge, active: exact ? pathname === target : pathname.startsWith(target) }
  })
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-bottom-nav)] px-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)] lg:hidden">
      <div className="pointer-events-auto mx-auto max-w-xl md:max-w-[52rem]">
        <LiquidGlassTabBar items={items} ariaLabel={dict.nav.mobile} variant="dock" />
      </div>
    </div>
  )
}
