'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LayoutGrid, MoreHorizontal, PackageSearch, ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/cart/cart-context'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'

/** Bottom navigation for phones and tablets (below lg, where the header links are hidden): Home · Shop · Cart · Track · More */
export function BottomNav() {
  const { locale, dict } = useLocale()
  const { count, ready } = useCart()
  const pathname = usePathname() || ''
  const items = [
    { href: '', label: dict.nav.home, icon: Home, exact: true },
    { href: '/shop', label: dict.nav.shop, icon: LayoutGrid },
    { href: '/cart', label: dict.nav.cart, icon: ShoppingBag, badge: ready ? count : 0 },
    { href: '/track', label: dict.nav.track, icon: PackageSearch },
    { href: '/more', label: dict.nav.more, icon: MoreHorizontal },
  ]
  return (
    <nav aria-label={dict.nav.mobile} className="fixed inset-x-0 bottom-0 z-[var(--z-bottom-nav)] border-t border-line bg-[color-mix(in_oklab,var(--surface)_88%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <ul className="grid h-[var(--bottom-nav-h)] grid-cols-5">
        {items.map(({ href: h, label, icon: Icon, exact, badge }) => {
          const target = href(locale, h || '/')
          const active = exact ? pathname === target : pathname.startsWith(target)
          return (
            <li key={label}>
              <Link href={target} aria-current={active ? 'page' : undefined}
                className={`relative flex h-full flex-col items-center justify-center gap-1 text-[0.68rem] font-medium transition-colors ${active ? 'text-brand' : 'text-muted'}`}>
                <span className={`relative grid h-8 w-12 place-items-center rounded-full transition-all duration-300 ease-[var(--ease-out-soft)] ${active ? 'bg-brand-soft' : ''}`}>
                  <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                  {!!badge && badge > 0 && (
                    <span className="num absolute -top-1 end-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.6rem] font-bold text-[#1b1206]">{badge > 99 ? '99+' : badge}</span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
