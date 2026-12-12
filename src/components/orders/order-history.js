import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ChevronDown, Package } from 'lucide-react';
import { plural } from '@/lib/i18n';
import { href, pick } from '@/lib/i18n/config';
import { DEFAULT_CURRENCY, formatDateTime, formatMoney } from '@/lib/format';
import { ProductMedia } from '@/components/product/product-media';
import { EmptyState } from '@/components/ui/states';
import { OrderView } from './order-view';
const isActive = (o) => !o.is_final && !o.is_cancelled;
/** A signed-in customer's orders: the ones still on their way open at the top, past ones folded below. */
export function OrderHistory({ orders, locale, dict }) {
    if (orders.length === 0) {
        return _jsx(EmptyState, { icon: Package, title: dict.track.noOrders, action: { href: href(locale, '/shop'), label: dict.actions.shopNow } });
    }
    const active = orders.filter(isActive);
    const past = orders.filter((o) => !isActive(o));
    return (_jsxs("div", { className: "space-y-12", children: [active.length > 0 && (_jsxs("section", { "aria-labelledby": "active-h", children: [_jsx("h2", { id: "active-h", className: "mb-5 font-display text-2xl", children: dict.track.active }), _jsx("div", { className: "space-y-4", children: active.map((o) => _jsx(OrderCard, { order: o, locale: locale, dict: dict, open: active.length === 1 }, o.reference)) })] })), past.length > 0 && (_jsxs("section", { "aria-labelledby": "past-h", children: [_jsx("h2", { id: "past-h", className: "mb-5 font-display text-2xl", children: dict.track.past }), _jsx("div", { className: "space-y-4", children: past.map((o) => _jsx(OrderCard, { order: o, locale: locale, dict: dict }, o.reference)) })] }))] }));
}
function OrderCard({ order, locale, dict, open = false }) {
    const money = formatMoney(order.totals.total, locale, { ...DEFAULT_CURRENCY, code: order.currency });
    const tone = order.is_cancelled || order.status === 'returned' ? 'bg-danger-soft text-danger'
        : order.status === 'delivered' ? 'bg-success-soft text-success' : 'bg-brand-soft text-brand';
    const count = order.items.reduce((n, it) => n + it.quantity, 0);
    return (_jsxs("details", { open: open, className: "group card overflow-hidden", children: [_jsxs("summary", { className: "flex cursor-pointer list-none items-center gap-4 p-4 md:p-5 [&::-webkit-details-marker]:hidden", children: [_jsx("span", { className: "flex shrink-0 -space-x-3 rtl:space-x-reverse", "aria-hidden": true, children: order.items.slice(0, 3).map((it, i) => (_jsx("span", { className: "relative h-12 w-12 overflow-hidden rounded-full border-2 border-surface bg-surface-2", children: _jsx(ProductMedia, { image: it.image_path, visual: it.visual, alt: "", sizes: "48px", variant: "thumb" }) }, i))) }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsxs("span", { className: "flex flex-wrap items-center gap-2", children: [_jsx("span", { className: "num ltr font-semibold", children: order.reference }), _jsx("span", { className: `badge ${tone}`, children: pick(order, 'status_name', locale) })] }), _jsxs("span", { className: "num mt-1 block text-sm text-muted", children: [formatDateTime(order.created_at, locale), " \u00B7 ", plural(locale, dict.track.itemsCount, count)] })] }), _jsx("span", { className: "num shrink-0 font-semibold", children: money }), _jsx(ChevronDown, { size: 18, className: "shrink-0 text-muted transition group-open:rotate-180", "aria-hidden": true })] }), _jsx("div", { className: "border-t border-line bg-surface-2/40 p-4 md:p-6", children: _jsx(OrderView, { order: order, locale: locale, dict: dict, idPrefix: `o-${order.reference}-` }) })] }));
}
