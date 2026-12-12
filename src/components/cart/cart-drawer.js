'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@/lib/client-hooks';
import Link from '@/lib/compat/link';
import { ShoppingBag, X } from 'lucide-react';
import { useCart } from './cart-context';
import { CartLines, CartSummary } from './cart-lines';
import { useLocale } from '@/components/providers/locale';
import { href, pick } from '@/lib/i18n/config';
import { fmt } from '@/lib/i18n';
/** Desktop: side drawer (native modal dialog → focus trap, Esc, inert page). Mobile: a toast linking to /cart. */
export function CartDrawer() {
    const { open, setOpen, items, lastAdded } = useCart();
    const { locale, dict } = useLocale();
    const ref = useRef(null);
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const [toastSeen, setToastSeen] = useState(null);
    const shown = open && isDesktop;
    const toast = lastAdded && !isDesktop && toastSeen !== lastAdded.at ? fmt(dict.product.added, { name: pick(lastAdded, 'name', locale) }) : null;
    // Mirror state onto the native dialog (only DOM calls here). Shrinking to mobile closes it,
    // and the dialog's close event then resets the cart's open state.
    useEffect(() => {
        const d = ref.current;
        if (!d)
            return;
        if (shown && !d.open)
            d.showModal();
        if (!shown && d.open)
            d.close();
    }, [shown]);
    useEffect(() => {
        if (!lastAdded || isDesktop)
            return;
        const t = window.setTimeout(() => setToastSeen(lastAdded.at), 3200);
        return () => window.clearTimeout(t);
    }, [lastAdded, isDesktop]);
    return (_jsxs(_Fragment, { children: [_jsx("dialog", { ref: ref, onClose: () => setOpen(false), onClick: (e) => { if (e.target === ref.current)
                    setOpen(false); }, "aria-labelledby": "cart-title", className: "cart-drawer fixed inset-y-0 end-0 start-auto m-0 h-dvh max-h-none w-full max-w-[440px] bg-bg p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px]", children: _jsxs("div", { className: "flex h-full flex-col", children: [_jsxs("div", { className: "flex items-center justify-between border-b border-line px-6 py-4", children: [_jsx("h2", { id: "cart-title", className: "font-display text-2xl", children: dict.cart.title }), _jsx("button", { type: "button", className: "icon-btn", onClick: () => setOpen(false), "aria-label": dict.nav.close, children: _jsx(X, { size: 20, "aria-hidden": true }) })] }), items.length === 0 ? (_jsxs("div", { className: "flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center", children: [_jsx("span", { className: "grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted", children: _jsx(ShoppingBag, { size: 26, "aria-hidden": true }) }), _jsx("p", { className: "font-display text-xl", children: dict.cart.empty }), _jsx("p", { className: "text-sm text-muted", children: dict.cart.emptyHint }), _jsx(Link, { href: href(locale, '/shop'), onClick: () => setOpen(false), className: "btn btn-primary mt-2", children: dict.actions.shopNow })] })) : (_jsxs(_Fragment, { children: [_jsx("div", { className: "flex-1 overflow-y-auto px-6", children: _jsx(CartLines, { compact: true, onNavigate: () => setOpen(false) }) }), _jsx("div", { className: "border-t border-line bg-surface px-6 py-5", children: _jsx(CartSummary, { onCheckout: () => setOpen(false) }) })] }))] }) }), toast && (_jsxs("div", { role: "status", className: "fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+10px)] z-[var(--z-toast)] flex animate-[rise_0.5s_var(--ease-out-soft)] items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-ink px-4 py-3 text-sm text-bg shadow-xl md:hidden", children: [_jsx("span", { className: "line-clamp-2", children: toast }), _jsx(Link, { href: href(locale, '/cart'), className: "shrink-0 font-semibold underline underline-offset-4", children: dict.actions.viewCart })] }))] }));
}
