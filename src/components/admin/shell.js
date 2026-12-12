'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import Image from '@/lib/compat/image';
import Link from '@/lib/compat/link';
import { usePathname } from '@/lib/compat/navigation';
import { BarChart3, Boxes, ChevronRight, ExternalLink, FolderTree, LayoutDashboard, LogOut, Menu, Package, Settings, ShoppingBag, Tag, Truck, Users, Warehouse, X, } from 'lucide-react';
import { useAdmin } from './provider';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { LocaleSwitch } from '@/components/layout/locale-switch';
import { signOut } from '@/app/actions/auth';
const GROUPS = [
    { key: 'sell', items: [
            { href: '', key: 'overview', icon: LayoutDashboard, need: 'team' },
            { href: '/orders', key: 'orders', icon: ShoppingBag, need: 'team' },
            { href: '/delivery', key: 'delivery', icon: Truck, need: 'team' },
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
];
function NavList({ onNavigate }) {
    const { d, can, locale } = useAdmin();
    const pathname = usePathname() || '';
    const base = `/${locale}/admin`;
    return (_jsx("nav", { "aria-label": d.brand, className: "flex-1 overflow-y-auto px-3 py-4", children: GROUPS.map((g) => {
            const items = g.items.filter((i) => can[i.need]);
            if (!items.length)
                return null;
            return (_jsxs("div", { className: "mb-5", children: [_jsx("p", { className: "px-3 pb-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[var(--a-side-muted)]", children: d.nav.groups[g.key] }), _jsx("ul", { className: "space-y-0.5", children: items.map(({ href, key, icon: Icon }) => {
                            const full = base + href;
                            const active = href === '' ? pathname === base : pathname.startsWith(full);
                            return (_jsx("li", { children: _jsxs(Link, { href: full, onClick: onNavigate, "aria-current": active ? 'page' : undefined, className: `group flex h-9 items-center gap-3 rounded-[var(--radius-sm)] px-3 text-[0.9rem] transition-colors ${active ? 'bg-white/[0.08] text-white' : 'text-[var(--a-side-ink)]/80 hover:bg-white/[0.05] hover:text-white'}`, children: [_jsx(Icon, { size: 17, "aria-hidden": true, className: active ? 'text-[#7fd19c]' : 'opacity-70 group-hover:opacity-100' }), _jsx("span", { children: d.nav[key] }), active && _jsx("span", { "aria-hidden": true, className: "ms-auto h-1.5 w-1.5 rounded-full bg-[#7fd19c]" })] }) }, key));
                        }) })] }, g.key));
        }) }));
}
function SideFooter({ name, email, roles }) {
    const { d, locale } = useAdmin();
    return (_jsx("div", { className: "border-t border-[var(--a-side-line)] p-3", children: _jsxs("div", { className: "flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-2", children: [_jsx("span", { className: "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-semibold uppercase", children: (name || email).slice(0, 1) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("p", { className: "truncate text-sm font-medium text-white", children: name || email }), _jsx("p", { className: "truncate text-xs text-[var(--a-side-muted)]", children: roles.map((r) => d.roles[r] ?? r).join(' · ') })] }), _jsxs("form", { action: signOut, children: [_jsx("input", { type: "hidden", name: "locale", value: locale }), _jsx("button", { className: "grid h-8 w-8 place-items-center rounded-full text-[var(--a-side-muted)] hover:bg-white/10 hover:text-white", "aria-label": d.signOut, title: d.signOut, children: _jsx(LogOut, { size: 16, "aria-hidden": true, className: "rtl:rotate-180" }) })] })] }) }));
}
function Brand() {
    const { d, locale } = useAdmin();
    return (_jsxs(Link, { href: `/${locale}/admin`, className: "flex items-center gap-3 px-5 pb-2 pt-5", children: [_jsx(Image, { src: "/brand/logo-256.webp", alt: "", width: 34, height: 34, className: "rounded-full" }), _jsxs("span", { className: "leading-tight", children: [_jsx("span", { className: "block text-[0.95rem] font-semibold text-white", children: locale === 'ar' ? 'مرج الحمام' : 'Marj Alhamam' }), _jsx("span", { className: "block text-xs text-[var(--a-side-muted)]", children: d.brand })] })] }));
}
function Crumbs({ labels }) {
    const { d, locale } = useAdmin();
    const pathname = usePathname() || '';
    const parts = pathname.replace(`/${locale}/admin`, '').split('/').filter(Boolean);
    const crumbs = [{ href: `/${locale}/admin`, label: d.nav.overview }];
    parts.forEach((p, i) => {
        const href = `/${locale}/admin/${parts.slice(0, i + 1).join('/')}`;
        const label = d.nav[p] ?? labels[p] ?? (p === 'new' ? d.common.new : /^[0-9a-f-]{36}$/i.test(p) ? d.common.details : decodeURIComponent(p).slice(0, 24));
        crumbs.push({ href, label });
    });
    return (_jsx("nav", { "aria-label": "Breadcrumb", className: "min-w-0", children: _jsx("ol", { className: "flex items-center gap-1.5 truncate text-sm", children: crumbs.map((c, i) => (_jsxs("li", { className: "flex min-w-0 items-center gap-1.5", children: [i > 0 && _jsx(ChevronRight, { size: 14, "aria-hidden": true, className: "shrink-0 text-muted rtl:rotate-180" }), i === crumbs.length - 1
                        ? _jsx("span", { "aria-current": "page", className: "truncate font-medium", children: c.label })
                        : _jsx(Link, { href: c.href, className: "truncate text-muted hover:text-ink", children: c.label })] }, c.href))) }) }));
}
export function AdminShell({ children, name, email, roles }) {
    const { d, locale } = useAdmin();
    const navRef = useRef(null);
    const pathname = usePathname();
    useEffect(() => { navRef.current?.close(); }, [pathname]);
    return (_jsxs("div", { "data-admin": true, className: "min-h-dvh bg-bg lg:grid lg:grid-cols-[248px_1fr]", children: [_jsx("div", { "data-admin-chrome": true, className: "hidden bg-[var(--a-side)] lg:block", children: _jsxs("aside", { className: "sticky top-0 flex h-dvh flex-col text-[var(--a-side-ink)]", children: [_jsx(Brand, {}), _jsx(NavList, {}), _jsx(SideFooter, { name: name, email: email, roles: roles })] }) }), _jsx("dialog", { ref: navRef, className: "a-nav lg:hidden", "aria-label": d.menu, onClick: (e) => { if (e.target === navRef.current)
                    navRef.current?.close(); }, children: _jsxs("div", { className: "flex h-full flex-col", children: [_jsxs("div", { className: "flex items-start justify-between", children: [_jsx(Brand, {}), _jsx("button", { type: "button", onClick: () => navRef.current?.close(), className: "m-3 grid h-9 w-9 place-items-center rounded-full hover:bg-white/10", "aria-label": d.common.close, children: _jsx(X, { size: 18, "aria-hidden": true }) })] }), _jsx(NavList, { onNavigate: () => navRef.current?.close() }), _jsx(SideFooter, { name: name, email: email, roles: roles })] }) }), _jsxs("div", { className: "flex min-w-0 flex-col", children: [_jsxs("header", { "data-admin-chrome": true, className: "sticky top-0 z-[var(--z-header)] flex h-14 items-center gap-3 border-b border-line bg-[color-mix(in_oklab,var(--bg)_88%,transparent)] px-4 backdrop-blur-md md:px-6", children: [_jsx("button", { type: "button", className: "icon-btn -ms-2 lg:hidden", onClick: () => navRef.current?.showModal(), "aria-label": d.menu, children: _jsx(Menu, { size: 20, "aria-hidden": true }) }), _jsx(Crumbs, { labels: { report: d.inventory.report, receive: d.purchasing.receive } }), _jsxs("div", { className: "ms-auto flex items-center gap-1", children: [_jsxs(Link, { href: `/${locale}`, className: "btn btn-ghost btn-sm hidden sm:inline-flex", target: "_blank", children: [_jsx(ExternalLink, { size: 15, "aria-hidden": true }), " ", d.viewStore] }), _jsx(LocaleSwitch, {}), _jsx(ThemeToggle, {})] })] }), _jsx("main", { id: "main", className: "min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8", children: children })] })] }));
}
