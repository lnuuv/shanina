'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { AlertCircle, Trash2 } from 'lucide-react';
import { quoteLineFor, useCart } from './cart-context';
import { QuantityStepper } from './quantity';
import { useLocale } from '@/components/providers/locale';
import { ProductMedia } from '@/components/product/product-media';
import { errorMessage, fmt, plural } from '@/lib/i18n';
import { formatMoney } from '@/lib/format';
import { href, pick } from '@/lib/i18n/config';
export function CartLines({ compact = false, onNavigate }) {
    const { items, quote, setQuantity, remove } = useCart();
    const { locale, dict, currency } = useLocale();
    return (_jsx("ul", { className: "divide-y divide-line", children: items.map((item) => {
            const line = quoteLineFor(quote, items, item.key);
            const name = pick(line ?? item, 'name', locale) || pick(item, 'name', locale);
            const variant = pick(line ?? item, 'variant_name', locale);
            const options = (line?.options ?? []).map((o) => pick(o, 'name', locale)).join(' · ');
            const total = line?.ok ? line.line_total : (line?.unit_price ?? item.price) * item.quantity;
            return (_jsxs("li", { className: "flex gap-4 py-4", children: [_jsx(Link, { href: href(locale, `/product/${item.slug}`), onClick: onNavigate, className: `relative shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-surface-2 ${compact ? 'h-20 w-16' : 'h-28 w-24'}`, children: _jsx(ProductMedia, { image: item.image_path, visual: item.visual, alt: name, sizes: "96px", variant: "thumb" }) }), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col gap-1", children: [_jsxs("div", { className: "flex items-start justify-between gap-3", children: [_jsxs("div", { className: "min-w-0", children: [_jsx(Link, { href: href(locale, `/product/${item.slug}`), onClick: onNavigate, className: "font-display text-[1.02rem] leading-snug hover:underline", children: name }), (variant || options) && _jsx("p", { className: "mt-0.5 text-sm text-muted", children: [variant, options].filter(Boolean).join(' · ') })] }), _jsx("p", { className: "num shrink-0 font-semibold", children: formatMoney(total, locale, currency) })] }), line && !line.ok && (_jsxs("p", { className: "flex items-center gap-1.5 text-sm text-danger", role: "alert", children: [_jsx(AlertCircle, { size: 15, "aria-hidden": true }), line.error === 'out_of_stock' && line.available != null
                                        ? line.available > 0 ? fmt(dict.cart.available, { n: line.available }) : dict.product.outOfStock
                                        : errorMessage(dict, line.error)] })), _jsxs("div", { className: "mt-auto flex items-center justify-between pt-1", children: [_jsx(QuantityStepper, { size: "sm", value: item.quantity, onChange: (n) => setQuantity(item.key, n), label: `${dict.product.quantity}: ${name}` }), _jsx("button", { type: "button", onClick: () => remove(item.key), className: "icon-btn h-9 w-9 text-muted hover:text-danger", "aria-label": `${dict.actions.remove}: ${name}`, children: _jsx(Trash2, { size: 17, "aria-hidden": true }) })] })] })] }, item.key));
        }) }));
}
export function CartSummary({ onCheckout }) {
    const { items, quote, quoteError, quoting, count, minOrder } = useCart();
    const { locale, dict, currency } = useLocale();
    const hasErrors = quote?.lines.some((l) => !l.ok);
    // Below every minimum there is no way to order yet: say how much is left instead of a dead button.
    const left = quote && !quoting && minOrder > 0 ? Math.max(0, minOrder - quote.subtotal) : 0;
    const canCheckout = !!quote && !hasErrors && !quoting && left === 0;
    return (_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "flex items-baseline justify-between", children: [_jsxs("span", { className: "text-ink-soft", children: [dict.cart.subtotal, " ", _jsxs("span", { className: "text-sm text-muted", children: ["(", plural(locale, dict.cart.items, count), ")"] })] }), _jsx("span", { className: "num text-lg font-semibold", children: quote ? formatMoney(quote.subtotal, locale, currency) : quoting ? '…' : formatMoney(items.reduce((s, i) => s + i.price * i.quantity, 0), locale, currency) })] }), _jsxs("div", { className: "flex items-baseline justify-between text-sm text-muted", children: [_jsx("span", { children: dict.cart.delivery }), _jsx("span", { children: dict.cart.calculatedAtCheckout })] }), quoting && _jsx("p", { className: "text-sm text-muted", "aria-live": "polite", children: dict.cart.checking }), hasErrors && _jsx("p", { className: "rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger", role: "alert", children: dict.cart.changed }), quoteError && _jsx("p", { className: "rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger", role: "alert", children: errorMessage(dict, quoteError) }), left > 0 && (_jsxs("div", { role: "status", className: "rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft p-3 text-sm", children: [_jsx("p", { className: "font-semibold", children: fmt(dict.cart.minLeft, { amount: formatMoney(left, locale, currency), min: formatMoney(minOrder, locale, currency) }) }), _jsx(Link, { href: href(locale, '/shop'), onClick: onCheckout, className: "mt-1.5 inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4", children: dict.cart.keepShopping })] })), _jsx(Link, { href: href(locale, '/checkout'), onClick: onCheckout, "aria-disabled": !canCheckout, className: `btn btn-primary btn-lg w-full ${canCheckout ? '' : 'pointer-events-none opacity-50'}`, children: dict.actions.checkout }), _jsx("p", { className: "text-center text-xs text-muted", children: dict.cart.note })] }));
}
