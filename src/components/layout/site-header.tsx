'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Search, ShoppingBag, User } from 'lucide-react'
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
    { href: '/shop', label: dict.nav.shop },
    { href: '/categories', label: dict.nav.categories },
    { href: '/track', label: dict.nav.track },
    { href: '/about', label: dict.nav.about },
    { href: '/contact', label: dict.nav.contact },
  ]
  const solid = scrolled || !isHome

  return (
    <header
      className={`sticky top-0 z-[var(--z-header)] transition-[background-color,box-shadow,backdrop-filter] duration-500 ease-[var(--ease-out-soft)] ${solid ? 'bg-[color-mix(in_oklab,var(--bg)_82%,transparent)] shadow-[0_1px_0_var(--line)] backdrop-blur-xl backdrop-saturate-150' : 'bg-transparent'}`}
    >
      <div className="container-x flex h-[var(--header-h)] items-center gap-4">
        <BrandMark locale={locale} name={brandName} size={44} className="me-auto lg:me-0" />

        <nav aria-label={dict.nav.primary} className="mx-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {links.map((l) => {
              const active = pathname.startsWith(href(locale, l.href))
              return (
                <li key={l.href}>
                  <Link href={href(locale, l.href)} aria-current={active ? 'page' : undefined}
                    className={`relative rounded-full px-4 py-2 text-[0.95rem] transition-colors hover:text-ink ${active ? 'text-ink' : 'text-ink-soft'}`}>
                    {l.label}
                    <span aria-hidden className={`absolute inset-x-4 -bottom-0.5 h-px origin-center bg-accent transition-transform duration-500 ease-[var(--ease-out-soft)] ${active ? 'scale-x-100' : 'scale-x-0'}`} />
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-0.5">
          <Link href={href(locale, '/shop?focus=search')} className="icon-btn" aria-label={dict.nav.search} title={dict.nav.search}><Search size={20} aria-hidden /></Link>
          <LocaleSwitch className="hidden md:inline-grid" />
          <ThemeToggle />
          <Link href={href(locale, '/account')} className="icon-btn hidden md:inline-grid" aria-label={dict.nav.account} title={dict.nav.account}><User size={20} aria-hidden /></Link>
          <button type="button" onClick={() => setOpen(true)} className="icon-btn relative hidden md:inline-grid" title={dict.nav.cart}>
            <ShoppingBag size={20} aria-hidden />
            <span className="sr-only">{dict.nav.cart}{ready && count > 0 ? ` (${count})` : ''}</span>
            {ready && count > 0 && (
              <span key={count} aria-hidden className="num absolute -top-0.5 -end-0.5 grid h-5 min-w-5 animate-[rise_0.5s_var(--ease-milk)] place-items-center rounded-full bg-brand px-1 text-[0.68rem] font-bold text-on-brand">
                {count > 99 ? '99+' : count}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  )
}
