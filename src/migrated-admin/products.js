import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { Plus } from 'lucide-react';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { one, withParams } from '@/lib/admin/data';
import { formatMoney, formatNumber } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { mediaUrl } from '@/lib/env';
import { Empty, PageHeader, Panel, StatusPill, Tabs } from '@/components/admin/ui';
import { SearchBox, SelectFilter } from '@/components/admin/controls';
import { ProductVisual } from '@/components/product/product-visual';
export default async function ProductsPage({ params, searchParams }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const sp = await searchParams;
    const state = one(sp.state);
    const [rows, cats, config] = await Promise.all([
        rpc('admin_products', { p: { q: one(sp.q), category_id: one(sp.category), state } }),
        rpc('admin_categories'),
        getStoreConfig(),
    ]);
    const base = `/${locale}/admin/products`;
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.products.title, actions: _jsxs(Link, { href: `${base}/new`, className: "btn btn-primary btn-sm", children: [_jsx(Plus, { size: 15, "aria-hidden": true }), d.products.new] }) }), _jsx(Tabs, { items: [
                    { href: withParams(base, sp, { state: null }), label: d.all, active: !state },
                    { href: withParams(base, sp, { state: 'active' }), label: d.products.stateActive, active: state === 'active' },
                    { href: withParams(base, sp, { state: 'featured' }), label: d.products.stateFeatured, active: state === 'featured' },
                    { href: withParams(base, sp, { state: 'archived' }), label: d.products.stateArchived, active: state === 'archived' },
                ] }), _jsxs("div", { className: "mb-4 flex flex-wrap gap-3", children: [_jsx("div", { className: "min-w-[16rem] flex-1 sm:max-w-sm", children: _jsx(SearchBox, { placeholder: d.products.searchPlaceholder }) }), _jsx(SelectFilter, { param: "category", label: d.products.category, options: cats.map((c) => ({ value: c.id, label: pick(c, 'name', locale) })) })] }), _jsx(Panel, { pad: false, children: rows.length === 0 ? _jsx(Empty, { text: d.products.empty, action: { href: `${base}/new`, label: d.products.new } }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.name }), _jsx("th", { children: d.products.category }), _jsx("th", { className: "!text-end", children: d.common.price }), _jsx("th", { children: d.products.stock }), _jsx("th", { className: "!text-end", children: d.products.sold }), _jsx("th", { children: d.common.status })] }) }), _jsx("tbody", { children: rows.map((p) => {
                                    const img = mediaUrl(p.image_path);
                                    return (_jsxs("tr", { children: [_jsx("td", { children: _jsxs(Link, { href: `${base}/${p.id}`, className: "flex items-center gap-3", children: [_jsx("span", { className: "h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2", children: img ? _jsx("img", { src: img, alt: "", className: "h-full w-full object-cover" }) : _jsx(ProductVisual, { visual: p.visual, size: "thumb" }) }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block truncate font-medium hover:underline", children: pick(p, 'name', locale) }), _jsxs("span", { className: "num block text-xs text-muted", children: [p.sku ?? p.slug, p.variants > 0 ? ` · ${formatNumber(p.variants, locale)} ${d.products.variants}` : ''] })] }), p.is_demo && _jsx("span", { className: "rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft", children: d.common.demo })] }) }), _jsx("td", { className: "text-ink-soft", children: pick(p.category, 'name', locale) }), _jsx("td", { className: "num text-end", children: money(p.base_price) }), _jsx("td", { children: p.stock.available != null
                                                    ? _jsx("span", { className: `num ${p.stock.low_stock ? 'text-warning' : !p.stock.in_stock ? 'text-danger' : ''}`, children: formatNumber(p.stock.available, locale) })
                                                    : _jsx("span", { className: p.stock.in_stock ? 'text-muted' : 'text-danger', children: p.stock.in_stock ? d.common.none : '0' }) }), _jsx("td", { className: "num text-end", children: formatNumber(p.sold, locale) }), _jsxs("td", { className: "space-x-1 whitespace-nowrap rtl:space-x-reverse", children: [_jsx(StatusPill, { status: p.is_active ? 'ok' : 'empty', label: p.is_active ? d.products.stateActive : d.products.stateArchived }), p.is_featured && _jsx(StatusPill, { status: "ordered", label: d.products.stateFeatured })] })] }, p.id));
                                }) })] }) })) })] }));
}
