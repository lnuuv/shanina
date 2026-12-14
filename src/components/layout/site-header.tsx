'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Info, LayoutGrid, MessageCircle, PackageSearch, Search, ShoppingBag, Store, User } from 'lucide-react'
import { LiquidGlassActions, LiquidGlassTabBar, type GlassAction, type GlassTabItem } from '@/components/ui/liquid-glass-tab-bar'
import { useCart } from '@/components/cart/cart-context'
import { useLocale } from '@/components/providers/locale'
import { BrandMark } from '@/components/brand/logo'
import { ThemeToggle } from './theme-toggle'
import { LocaleSwitch } from './locale-switch'
import { href } from '@/lib/i18n/config'

export function SiteHeader({ brandName }: { brandName: string }) {
  const { locale, dict } = useLocale()
  const { count, setOpen, ready } = useCart()
  const pathname = usePathname() || ''
  const [scrolled, setScrolled] = useState(false)
  const isHome = pathname === `/${locale}`

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const links = [
    { href: '/', label: dict.nav.home, icon: Home, exact: true },
    { href: '/shop', label: dict.nav.shop, icon: Store },
    { href: '/categories', label: dict.nav.categories, icon: LayoutGrid },
    { href: '/track', label: dict.nav.track, icon: PackageSearch },
    { href: '/about', label: dict.nav.about, icon: Info },
    { href: '/contact', label: dict.nav.contact, icon: MessageCircle },
  ]
  const items: GlassTabItem[] = links.map((l) => {
    const target = href(locale, l.href)
    return { key: l.href, href: target, label: l.label, icon: l.icon, active: l.exact ? pathname === target : pathname.startsWith(target) }
  })
  const actions: GlassAction[] = [
    { key: 'search', node: <Link href={href(locale, '/shop?focus=search')} className="icon-btn" aria-label={dict.nav.search} title={dict.nav.search}><Search size={20} aria-hidden /><span aria-hidden className="lgt-act-lbl">{dict.actions.search}</span></Link> },
    { key: 'locale', node: <LocaleSwitch /> },
    { key: 'theme', node: <ThemeToggle /> },
    { key: 'account', active: pathname.startsWith(href(locale, '/account')),
      node: <Link href={href(locale, '/account')} className="icon-btn" aria-label={dict.nav.account} title={dict.nav.account}><User size={20} aria-hidden /><span aria-hidden className="lgt-act-lbl">{dict.nav.account}</span></Link> },
    { key: 'cart', node: (
      <button type="button" onClick={() => setOpen(true)} className="icon-btn relative hidden md:inline-grid" title={dict.nav.cart}>
        <ShoppingBag size={20} aria-hidden />
        <span aria-hidden className="lgt-act-lbl">{dict.nav.cart}</span>
        <span className="sr-only">{dict.nav.cart}{ready && count > 0 ? ` (${count})` : ''}</span>
        {ready && count > 0 && (
          <span key={count} aria-hidden className="num absolute -top-0.5 -end-0.5 grid h-5 min-w-5 animate-[rise_0.5s_var(--ease-milk)] place-items-center rounded-full bg-brand px-1 text-[0.68rem] font-semibold text-on-brand">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>) },
  ]
  const solid = scrolled || !isHome

  return (
    <header
      className={`sticky top-0 z-[var(--z-header)] transition-[background-color,box-shadow,backdrop-filter] duration-500 ease-[var(--ease-out-soft)] ${solid ? 'bg-[color-mix(in_oklab,var(--bg)_82%,transparent)] shadow-[0_1px_0_var(--line)] backdrop-blur-xl backdrop-saturate-150' : 'bg-transparent'}`}
    >
      <div className="container-x flex h-[var(--header-h)] items-center gap-4">
        <BrandMark locale={locale} name={brandName} size={44} className="me-auto lg:me-0" />

        <div className="mx-auto hidden lg:block">
          <LiquidGlassTabBar items={items} ariaLabel={dict.nav.primary} variant="header" />
        </div>

        <LiquidGlassActions ariaLabel={dict.nav.utilities} actions={actions} />
      </div>
    </header>
  )
}
