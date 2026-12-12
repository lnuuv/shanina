import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { PackageOpen } from 'lucide-react';
import { href, isLocale, pick } from '@/lib/i18n/config';
import { fmt, getDictionary, plural } from '@/lib/i18n';
import { ProductCard } from '@/components/product/product-card';
import { ShopFilters } from '@/components/shop/shop-filters';
import { EmptyState, OfflineNotice } from '@/components/ui/states';
const PER_PAGE = 12;
const one = (v) => (Array.isArray(v) ? v[0] : v) || undefined;
export default function ShopPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    const page = Math.max(1, Number(one(sp.page)) || 1);
    const categories = loadedCategories;
    const result = loadedResult;
    const active = categories.find((c) => c.slug === one(sp.category));
    const pages = result ? Math.max(1, Math.ceil(result.total / PER_PAGE)) : 1;
    const pageHref = (n) => {
        const next = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v && k !== 'page' && k !== 'focus' ? [[k, one(v)]] : [])));
        if (n > 1)
            next.set('page', String(n));
        return href(locale, `/shop${next.toString() ? `?${next}` : ''}`);
    };
    return (_jsxs("div", { className: "container-x pb-12 pt-10 md:pt-16", children: [_jsxs("header", { className: "mb-10 max-w-3xl", children: [_jsx("p", { className: "eyebrow mb-3", children: dict.nav.shop }), _jsx("h1", { className: "font-display text-[length:var(--text-display-lg)] leading-[1.02]", children: active ? pick(active, 'name', locale) : dict.shop.title }), _jsx("p", { className: "mt-4 text-lg text-ink-soft", children: active ? pick(active, 'description', locale) || dict.shop.lede : dict.shop.lede })] }), !result ? (_jsx(OfflineNotice, { dict: dict })) : (_jsxs("div", { className: "grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[280px_minmax(0,1fr)]", children: [_jsx("aside", { className: "min-w-0 lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start", children: _jsx(ShopFilters, { categories: categories, autoFocus: one(sp.focus) === 'search' }) }), _jsxs("section", { "aria-live": "polite", "aria-busy": "false", className: "min-w-0", children: [_jsx("p", { className: "mb-6 text-sm text-muted", children: plural(locale, dict.shop.results, result.total) }), result.items.length === 0 ? (_jsx(EmptyState, { icon: PackageOpen, title: result.total === 0 && !Object.keys(sp).length ? dict.shop.emptyCatalog : dict.shop.noResults, hint: Object.keys(sp).length ? dict.shop.noResultsHint : undefined, action: Object.keys(sp).length ? { href: href(locale, '/shop'), label: dict.actions.resetFilters } : undefined })) : (_jsx("ul", { className: "grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4", children: result.items.map((p, i) => _jsx("li", { children: _jsx(ProductCard, { product: p, locale: locale, dict: dict, priority: i < 3 }) }, p.id)) })), pages > 1 && (_jsxs("nav", { "aria-label": dict.shop.pagination, className: "mt-14 flex flex-wrap items-center justify-center gap-2", children: [page > 1 && _jsx(Link, { href: pageHref(page - 1), className: "btn btn-secondary btn-sm", rel: "prev", children: dict.shop.prev }), Array.from({ length: pages }, (_, i) => i + 1).map((n) => (_jsx(Link, { href: pageHref(n), "aria-current": n === page ? 'page' : undefined, className: "chip num min-w-10 justify-center", "aria-label": fmt(dict.shop.page, { n }), children: n }, n))), page < pages && _jsx(Link, { href: pageHref(page + 1), className: "btn btn-secondary btn-sm", rel: "next", children: dict.shop.next })] }))] })] }))] }));
}
