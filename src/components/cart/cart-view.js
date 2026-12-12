'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { ShoppingBag } from 'lucide-react';
import { useCart } from './cart-context';
import { CartLines, CartSummary } from './cart-lines';
import { useLocale } from '@/components/providers/locale';
import { href } from '@/lib/i18n/config';
/** Full-page cart (mobile primary, also reachable on desktop). */
export function CartView() {
    const { items, ready } = useCart();
    const { locale, dict } = useLocale();
    if (!ready)
        return _jsx("div", { className: "skeleton h-64 rounded-[var(--radius-xl)]", "aria-busy": "true" });
    if (items.length === 0) {
        return (_jsxs("div", { className: "mx-auto flex max-w-md flex-col items-center py-16 text-center", children: [_jsx("span", { className: "grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted", children: _jsx(ShoppingBag, { size: 26, "aria-hidden": true }) }), _jsx("h2", { className: "mt-5 font-display text-2xl", children: dict.cart.empty }), _jsx("p", { className: "mt-2 text-ink-soft", children: dict.cart.emptyHint }), _jsx(Link, { href: href(locale, '/shop'), className: "btn btn-primary mt-6", children: dict.actions.shopNow })] }));
    }
    return (_jsxs("div", { className: "grid gap-10 lg:grid-cols-[1fr_380px]", children: [_jsx(CartLines, {}), _jsxs("aside", { className: "lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start", children: [_jsx("div", { className: "card p-6", children: _jsx(CartSummary, {}) }), _jsx(Link, { href: href(locale, '/shop'), className: "btn btn-ghost mt-3 w-full", children: dict.actions.continueShopping })] })] }));
}
