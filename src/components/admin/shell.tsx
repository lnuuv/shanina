'use client'
import { useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3, Boxes, ChevronRight, ExternalLink, FolderTree, LayoutDashboard, LogOut, Menu, Package, Settings, ShoppingBag,
  Tag, Truck, Users, Warehouse, X,
} from 'lucide-react'
import { useAdmin } from './provider'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { LocaleSwitch } from '@/components/layout/locale-switch'
import { signOut } from '@/app/actions/auth'

type Item = { href: string; key: keyof ReturnType<typeof useAdmin>['d']['nav']; icon: typeof Package; need: 'team' | 'staff' | 'warehouse' | 'admin' }
const GROUPS: { key: 'sell' | 'catalog' | 'stock' | 'people' | 'store'; items: Item[] }[] = [
  { key: 'sell', items: [
    { href: '', key: 'overview', icon: LayoutDashboard, need: 'team' },
    { href: '/orders', key: 'orders', icon: ShoppingBag, need: 'team' },
    { href: '/delivery', key: 'delivery', icon: Truck, need: 'staff' },
  ] },
  { key: 'catalog', items: [
    { href: '/products', key: 'products', icon: Package, need: 'admin' },
    { href: '/categories', key: 'categories', icon: FolderTree, need: 'team' },
    { href: '/promotions', key: 'promotions', icon: Tag, need: 'admin' },
  ] },
  { key: 'stock', items: [
    { href: '/inventory', key: 'inventory', icon: Boxes, need: 'team' },
    { href: '/purchasing', key: 'purchasing', icon: Warehouse, need: 'warehouse' },
  ] },
  { key: 'people', items: [
    { href: '/customers', key: 'customers', icon: Users, need: 'staff' },
  ] },
  { key: 'store', items: [
    { href: '/analytics', key: 'analytics', icon: BarChart3, need: 'admin' },
    { href: '/settings', key: 'settings', icon: Settings, need: 'admin' },
  ] },
]

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { d, can, locale } = useAdmin()
  const pathname = usePathname() || ''
  const base = `/${locale}/admin`
  return (
    <nav aria-label={d.brand} className="flex-1 overflow-y-auto px-3 py-4">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => can[i.need])
        if (!items.length) return null
        return (
          <div key={g.key} className="mb-5">
            <p className="px-3 pb-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[var(--a-side-muted)]">{d.nav.groups[g.key]}</p>
            <ul className="space-y-0.5">
              {items.map(({ href, key, icon: Icon }) => {
                const full = base + href
                const active = href === '' ? pathname === base : pathname.startsWith(full)
                return (
                  <li key={key}>
                    <Link href={full} onClick={onNavigate} aria-current={active ? 'page' : undefined}
                      className={`group flex h-9 items-center gap-3 rounded-[var(--radius-sm)] px-3 text-[0.9rem] transition-colors ${active ? 'bg-white/[0.08] text-white' : 'text-[var(--a-side-ink)]/80 hover:bg-white/[0.05] hover:text-white'}`}>
                      <Icon size={17} aria-hidden className={active ? 'text-[#7fd19c]' : 'opacity-70 group-hover:opacity-100'} />
                      <span>{d.nav[key] as string}</span>
                      {active && <span aria-hidden className="ms-auto h-1.5 w-1.5 rounded-full bg-[#7fd19c]" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function SideFooter({ name, email, roles }: { name: string; email: string; roles: string[] }) {
  const { d, locale } = useAdmin()
  return (
    <div className="border-t border-[var(--a-side-line)] p-3">
      <div className="flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-semibold uppercase">{(name || email).slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{name || email}</p>
          <p className="truncate text-xs text-[var(--a-side-muted)]">{roles.map((r) => d.roles[r as keyof typeof d.roles] ?? r).join(' · ')}</p>
        </div>
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button className="grid h-8 w-8 place-items-center rounded-full text-[var(--a-side-muted)] hover:bg-white/10 hover:text-white" aria-label={d.signOut} title={d.signOut}>
            <LogOut size={16} aria-hidden className="rtl:rotate-180" />
          </button>
        </form>
      </div>
    </div>
  )
}

function Brand() {
  const { d, locale } = useAdmin()
  return (
    <Link href={`/${locale}/admin`} className="flex items-center gap-3 px-5 pb-2 pt-5">
      <Image src="/brand/logo-256.webp" alt="" width={34} height={34} className="rounded-full" />
      <span className="leading-tight">
        <span className="block text-[0.95rem] font-semibold text-white">{locale === 'ar' ? 'مرج الحمام' : 'Marj Alhamam'}</span>
        <span className="block text-xs text-[var(--a-side-muted)]">{d.brand}</span>
      </span>
    </Link>
  )
}

function Crumbs({ labels }: { labels: Record<string, string> }) {
  const { d, locale } = useAdmin()
  const pathname = usePathname() || ''
  const parts = pathname.replace(`/${locale}/admin`, '').split('/').filter(Boolean)
  const crumbs = [{ href: `/${locale}/admin`, label: d.nav.overview }]
  parts.forEach((p, i) => {
    const href = `/${locale}/admin/${parts.slice(0, i + 1).join('/')}`
    const label = (d.nav as Record<string, unknown>)[p] as string | undefined ?? labels[p] ?? (p === 'new' ? d.common.new : /^[0-9a-f-]{36}$/i.test(p) ? d.common.details : decodeURIComponent(p).slice(0, 24))
    crumbs.push({ href, label })
  })
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 truncate text-sm">
        {crumbs.map((c, i) => (
          <li key={c.href} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} aria-hidden className="shrink-0 text-muted rtl:rotate-180" />}
            {i === crumbs.length - 1
              ? <span aria-current="page" className="truncate font-medium">{c.label}</span>
              : <Link href={c.href} className="truncate text-muted hover:text-ink">{c.label}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function AdminShell({ children, name, email, roles }: { children: React.ReactNode; name: string; email: string; roles: string[] }) {
  const { d, locale } = useAdmin()
  const navRef = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  useEffect(() => { navRef.current?.close() }, [pathname])
  return (
    <div data-admin className="min-h-dvh bg-bg lg:grid lg:grid-cols-[248px_1fr]">
      <div data-admin-chrome className="hidden bg-[var(--a-side)] lg:block">
        <aside className="sticky top-0 flex h-dvh flex-col text-[var(--a-side-ink)]">
          <Brand />
          <NavList />
          <SideFooter name={name} email={email} roles={roles} />
        </aside>
      </div>
      <dialog ref={navRef} className="a-nav lg:hidden" aria-label={d.menu} onClick={(e) => { if (e.target === navRef.current) navRef.current?.close() }}>
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between"><Brand />
            <button type="button" onClick={() => navRef.current?.close()} className="m-3 grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label={d.common.close}><X size={18} aria-hidden /></button></div>
          <NavList onNavigate={() => navRef.current?.close()} />
          <SideFooter name={name} email={email} roles={roles} />
        </div>
      </dialog>
      <div className="flex min-w-0 flex-col">
        <header data-admin-chrome className="sticky top-0 z-[var(--z-header)] flex h-14 items-center gap-3 border-b border-line bg-[color-mix(in_oklab,var(--bg)_88%,transparent)] px-4 backdrop-blur-md md:px-6">
          <button type="button" className="icon-btn -ms-2 lg:hidden" onClick={() => navRef.current?.showModal()} aria-label={d.menu}><Menu size={20} aria-hidden /></button>
          <Crumbs labels={{ report: d.inventory.report, receive: d.purchasing.receive }} />
          <div className="ms-auto flex items-center gap-1">
            <Link href={`/${locale}`} className="btn btn-ghost btn-sm hidden sm:inline-flex" target="_blank"><ExternalLink size={15} aria-hidden /> {d.viewStore}</Link>
            <LocaleSwitch />
            <ThemeToggle />
          </div>
        </header>
        <main id="main" className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  )
}
