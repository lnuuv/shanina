import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { LiquidGlassTabBar } from '@/components/ui/liquid-glass-tab-bar';
'use client';
import { useEffect, useState } from 'react';
import Link from '@/lib/compat/link';
import { usePathname } from '@/lib/compat/navigation';
import { Search, ShoppingBag, User, Home, Store, LayoutGrid, PackageSearch, Info, MessageCircle } from 'lucide-react';
import { useCart } from '@/components/cart/cart-context';
import { useLocale } from '@/components/providers/locale';
import { BrandMark } from '@/components/brand/logo';
import { ThemeToggle } from './theme-toggle';
import { LocaleSwitch } from './locale-switch';
import { href } from '@/lib/i18n/config';
export function SiteHeader({ brandName }) {
    const { locale, dict } = useLocale();
    const { count, setOpen, ready } = useCart();
    const pathname = usePathname() || '';
    const [scrolled, setScrolled] = useState(false);
    const isHome = pathname === `/${locale}`;
    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 12);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    const links = [
        { href: '/', label: dict.nav.home, icon: Home },
        { href: '/shop', label: dict.nav.shop, icon: Store },
        { href: '/categories', label: dict.nav.categories, icon: LayoutGrid },
        { href: '/track', label: dict.nav.track, icon: PackageSearch },
        { href: '/about', label: dict.nav.about, icon: Info },
        { href: '/contact', label: dict.nav.contact, icon: MessageCircle },
    ];
    const solid = scrolled || !isHome;
    return (_jsx("header", { className: `sticky top-0 z-[var(--z-header)] transition-[background-color,box-shadow,backdrop-filter] duration-500 ease-[var(--ease-out-soft)] ${solid ? 'bg-[color-mix(in_oklab,var(--bg)_82%,transparent)] shadow-[0_1px_0_var(--line)] backdrop-blur-xl backdrop-saturate-150' : 'bg-transparent'}`, children: _jsxs("div", { className: "container-x flex h-[var(--header-h)] items-center gap-4", children: [_jsx(BrandMark, { locale: locale, name: brandName, size: 44, className: "me-auto lg:me-0" }), _jsx(LiquidGlassTabBar, { className: "mx-auto hidden lg:block", items: links.map(l => ({ ...l, href: href(locale, l.href), active: l.href === '/' ? pathname === href(locale, '/') : pathname.startsWith(href(locale, l.href)) })) }), _jsxs("div", { className: "flex items-center gap-0.5", children: [_jsx(Link, { href: href(locale, '/shop?focus=search'), className: "icon-btn", "aria-label": dict.nav.search, title: dict.nav.search, children: _jsx(Search, { size: 20, "aria-hidden": true }) }), _jsx(LocaleSwitch, {}), _jsx(ThemeToggle, {}), _jsx(Link, { href: href(locale, '/account'), className: "icon-btn", "aria-label": dict.nav.account, title: dict.nav.account, children: _jsx(User, { size: 20, "aria-hidden": true }) }), _jsxs("button", { type: "button", onClick: () => setOpen(true), className: "icon-btn relative hidden md:inline-grid", title: dict.nav.cart, children: [_jsx(ShoppingBag, { size: 20, "aria-hidden": true }), _jsxs("span", { className: "sr-only", children: [dict.nav.cart, ready && count > 0 ? ` (${count})` : ''] }), ready && count > 0 && (_jsx("span", { "aria-hidden": true, className: "num absolute -top-0.5 -end-0.5 grid h-5 min-w-5 animate-[rise_0.5s_var(--ease-milk)] place-items-center rounded-full bg-brand px-1 text-[0.68rem] font-bold text-on-brand", children: count > 99 ? '99+' : count }, count))] })] })] }) }));
}
