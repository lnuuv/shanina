'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from '@/lib/compat/navigation';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useLocale } from '@/components/providers/locale';
import { pick } from '@/lib/i18n/config';
const SORTS = ['featured', 'best_selling', 'newest', 'price_asc', 'price_desc'];
/** All filters live in the URL (shareable, back-button friendly); the server renders the results. */
export function ShopFilters({ categories, autoFocus }) {
    const { locale, dict } = useLocale();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const [pending, start] = useTransition();
    const [q, setQ] = useState(params.get('q') ?? '');
    const [priceError, setPriceError] = useState(false);
    const sheet = useRef(null);
    const firstRun = useRef(true);
    const update = (patch) => {
        const next = new URLSearchParams(params.toString());
        for (const [k, v] of Object.entries(patch)) {
            if (v)
                next.set(k, v);
            else
                next.delete(k);
        }
        next.delete('page');
        next.delete('focus');
        start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, { scroll: false }));
    };
    // Debounced search-as-you-type.
    useEffect(() => {
        if (firstRun.current) {
            firstRun.current = false;
            return;
        }
        const t = window.setTimeout(() => update({ q: q.trim() || null }), 320);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);
    const category = params.get('category');
    const inStock = params.get('availability') === 'in_stock';
    const sort = params.get('sort') ?? 'featured';
    const active = [category, inStock, params.get('price_min'), params.get('price_max'), params.get('q')].filter(Boolean).length;
    const panel = (_jsxs("div", { className: "space-y-8", children: [_jsxs("fieldset", { children: [_jsx("legend", { className: "label mb-3", children: dict.shop.category }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", className: "chip", "aria-pressed": !category, onClick: () => update({ category: null }), children: dict.shop.all }), categories.map((c) => (_jsx("button", { type: "button", className: "chip", "aria-pressed": category === c.slug, onClick: () => update({ category: category === c.slug ? null : c.slug }), children: pick(c, 'name', locale) }, c.id)))] })] }), _jsxs("fieldset", { children: [_jsx("legend", { className: "label mb-3", children: dict.shop.availability }), _jsxs("label", { className: "flex cursor-pointer items-center gap-3", children: [_jsx("input", { type: "checkbox", className: "peer sr-only", checked: inStock, onChange: (e) => update({ availability: e.target.checked ? 'in_stock' : null }) }), _jsx("span", { className: "relative h-6 w-11 rounded-full bg-surface-3 transition-colors after:absolute after:start-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-surface after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] rtl:peer-checked:after:-translate-x-5" }), _jsx("span", { children: dict.shop.inStockOnly })] })] }), _jsxs("fieldset", { children: [_jsx("legend", { className: "label mb-3", children: dict.shop.price }), _jsxs("form", { className: "flex items-center gap-2", onSubmit: (e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            const min = String(f.get('min') || ''), max = String(f.get('max') || '');
                            // A reversed range would just show "no results": say so instead.
                            const reversed = min !== '' && max !== '' && Number(min) > Number(max);
                            setPriceError(reversed);
                            if (!reversed)
                                update({ price_min: min || null, price_max: max || null });
                        }, children: [_jsx("input", { name: "min", type: "number", min: 0, step: "0.05", inputMode: "decimal", defaultValue: params.get('price_min') ?? '', placeholder: dict.shop.min, "aria-label": dict.shop.min, className: "input num !min-h-11" }), _jsx("span", { className: "text-muted", children: "\u2013" }), _jsx("input", { name: "max", type: "number", min: 0, step: "0.05", inputMode: "decimal", defaultValue: params.get('price_max') ?? '', placeholder: dict.shop.max, "aria-label": dict.shop.max, className: "input num !min-h-11" }), _jsx("button", { className: "btn btn-secondary btn-sm shrink-0 !min-h-11", children: dict.actions.apply })] }), priceError && _jsx("p", { className: "mt-2 text-sm text-danger", role: "alert", children: dict.shop.priceRange })] }), active > 0 && (_jsxs("button", { type: "button", className: "btn btn-ghost btn-sm -ms-3", onClick: () => { setQ(''); start(() => router.replace(pathname, { scroll: false })); }, children: [_jsx(X, { size: 16, "aria-hidden": true }), " ", dict.actions.resetFilters] }))] }));
    return (_jsxs("div", { className: "space-y-6", "data-pending": pending || undefined, children: [_jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-stretch", children: [_jsxs("label", { className: "relative flex-1", children: [_jsx("span", { className: "sr-only", children: dict.nav.search }), _jsx(Search, { size: 18, "aria-hidden": true, className: "pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" }), _jsx("input", { type: "search", value: q, onChange: (e) => setQ(e.target.value), placeholder: dict.shop.searchPlaceholder, autoFocus: autoFocus, className: "input !rounded-full !ps-11", enterKeyHint: "search" })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("label", { className: "sr-only", htmlFor: "sort", children: dict.shop.sort }), _jsx("select", { id: "sort", className: "input !min-h-12 !rounded-full max-lg:flex-1 sm:w-56 lg:w-full", value: sort, onChange: (e) => update({ sort: e.target.value === 'featured' ? null : e.target.value }), children: SORTS.map((s) => _jsx("option", { value: s, children: dict.shop.sorts[s] }, s)) }), _jsxs("button", { type: "button", className: "btn btn-secondary relative !min-h-12 lg:hidden", onClick: () => sheet.current?.showModal(), children: [_jsx(SlidersHorizontal, { size: 18, "aria-hidden": true }), " ", dict.actions.filters, active > 0 && _jsx("span", { className: "num grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[0.7rem] text-on-brand", children: active })] })] })] }), _jsx("div", { className: "hidden lg:block", children: panel }), _jsxs("dialog", { ref: sheet, className: "filter-sheet m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-[var(--radius-xl)] bg-bg p-0 text-ink backdrop:bg-black/40 lg:hidden", "aria-label": dict.actions.filters, onClick: (e) => { if (e.target === sheet.current)
                    sheet.current?.close(); }, children: [_jsxs("div", { className: "flex items-center justify-between border-b border-line px-5 py-4", children: [_jsx("h2", { className: "font-display text-xl", children: dict.actions.filters }), _jsx("button", { type: "button", className: "icon-btn", onClick: () => sheet.current?.close(), "aria-label": dict.nav.close, children: _jsx(X, { size: 20, "aria-hidden": true }) })] }), _jsx("div", { className: "overflow-y-auto px-5 py-6", children: panel }), _jsx("div", { className: "border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]", children: _jsx("button", { type: "button", className: "btn btn-primary w-full", onClick: () => sheet.current?.close(), children: dict.actions.showResults }) })] })] }));
}
