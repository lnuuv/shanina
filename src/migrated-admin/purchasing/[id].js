import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc, RpcError } from '@/lib/admin/rpc';
import { purchasableItems, suppliers } from '@/lib/admin/purchasing';
import { displayPhone, formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Dl, PageHeader, Panel, StatusPill } from '@/components/admin/ui';
import { ActionButton, PrintButton } from '@/components/admin/controls';
import { PoForm, ReceiveForm } from '@/components/admin/purchasing';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function PoPage({ params }) {
    const { locale, id } = await params;
    if (!isLocale(locale) || !UUID.test(id))
        notFound();
    await requireRole(locale, 'warehouse');
    const d = getAdminDictionary(locale);
    let po;
    try {
        po = await rpc('admin_purchase_order', { p_id: id });
    }
    catch (e) {
        if (e instanceof RpcError && e.key !== 'forbidden')
            notFound();
        throw e;
    }
    const config = await getStoreConfig();
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    const Back = locale === 'ar' ? ArrowRight : ArrowLeft;
    const draft = po.status === 'draft';
    const receivable = po.status === 'ordered' || po.status === 'partially_received';
    const [sups, items] = draft ? await Promise.all([suppliers(), purchasableItems()]) : [[], []];
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { href: `/${locale}/admin/purchasing`, className: "mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink no-print", children: [_jsx(Back, { size: 15, "aria-hidden": true }), " ", d.purchasing.title] }), _jsx(PageHeader, { title: po.reference, actions: _jsxs(_Fragment, { children: [_jsx(PrintButton, {}), draft && _jsx(ActionButton, { op: "setPurchaseOrderStatus", args: { p_id: po.id, p_status: 'ordered' }, children: d.purchasing.markOrdered }), (draft || (po.status === 'ordered' && po.receipts.length === 0)) && (_jsx(ActionButton, { op: "setPurchaseOrderStatus", args: { p_id: po.id, p_status: 'cancelled' }, confirm: d.purchasing.cancelPo, className: "btn btn-ghost btn-sm text-danger", children: d.purchasing.cancelPo }))] }), children: _jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2 text-sm text-muted", children: [_jsx(StatusPill, { status: po.status, label: d.purchasing.statuses[po.status] ?? po.status }), _jsx("span", { children: po.supplier.name }), po.supplier.phone && _jsx("a", { href: `tel:${po.supplier.phone}`, className: "num ltr hover:underline", children: displayPhone(po.supplier.phone) })] }) }), draft ? (_jsx(Panel, { className: "max-w-5xl", children: _jsx(PoForm, { suppliers: sups, items: items, po: { ...po, items: po.items } }) })) : (_jsxs("div", { className: "grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]", children: [_jsxs("div", { className: "min-w-0 space-y-6", children: [_jsxs(Panel, { title: d.common.items, pad: false, children: [_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.purchasing.item }), _jsx("th", { className: "!text-end", children: d.purchasing.ordered }), _jsx("th", { className: "!text-end", children: d.purchasing.received }), _jsx("th", { className: "!text-end", children: d.inventory.cost }), _jsx("th", { className: "!text-end", children: d.common.total })] }) }), _jsx("tbody", { children: po.items.map((l) => (_jsxs("tr", { children: [_jsxs("td", { children: [pick(l, 'name', locale), _jsx("span", { className: "block text-xs text-muted", children: l.unit })] }), _jsx("td", { className: "num text-end", children: formatQty(l.quantity_ordered, locale) }), _jsx("td", { className: `num text-end ${l.quantity_received >= l.quantity_ordered ? 'text-success' : ''}`, children: formatQty(l.quantity_received, locale) }), _jsx("td", { className: "num text-end", children: money(l.unit_cost) }), _jsx("td", { className: "num text-end", children: money(l.line_total) })] }, l.id))) })] }) }), _jsxs("dl", { className: "ms-auto max-w-xs space-y-1.5 border-t border-line px-5 py-4 text-sm", children: [_jsxs("div", { className: "flex justify-between", children: [_jsx("dt", { className: "text-muted", children: d.orders.subtotal }), _jsx("dd", { className: "num", children: money(po.subtotal) })] }), po.tax_total > 0 && _jsxs("div", { className: "flex justify-between", children: [_jsx("dt", { className: "text-muted", children: d.purchasing.taxTotal }), _jsx("dd", { className: "num", children: money(po.tax_total) })] }), po.shipping_cost > 0 && _jsxs("div", { className: "flex justify-between", children: [_jsx("dt", { className: "text-muted", children: d.purchasing.shipping }), _jsx("dd", { className: "num", children: money(po.shipping_cost) })] }), _jsxs("div", { className: "flex justify-between border-t border-line pt-2 font-semibold", children: [_jsx("dt", { children: d.common.total }), _jsx("dd", { className: "num", children: money(po.total) })] })] })] }), receivable && _jsx(Panel, { title: d.purchasing.receive, className: "no-print", children: _jsx(ReceiveForm, { poId: po.id, supplierId: po.supplier.id, lines: po.items }) })] }), _jsxs("div", { className: "min-w-0 space-y-6", children: [_jsx(Panel, { title: d.orders.details, children: _jsx(Dl, { rows: [[d.common.date, _jsx("span", { className: "num", children: formatDate(po.order_date, locale) }, "d")],
                                        [d.purchasing.expected, po.expected_date ? _jsx("span", { className: "num", children: formatDate(po.expected_date, locale) }, "e") : d.common.none],
                                        ...(po.notes ? [[d.common.notes, po.notes]] : [])] }) }), _jsx(Panel, { title: d.purchasing.receipts, children: po.receipts.length === 0 ? _jsx("p", { className: "text-sm text-muted", children: d.purchasing.empty }) : (_jsx("ul", { className: "space-y-4 text-sm", children: po.receipts.map((r) => (_jsxs("li", { className: "rounded-[var(--radius-sm)] border border-line p-3", children: [_jsxs("div", { className: "flex justify-between gap-2", children: [_jsx("span", { className: "num font-medium", children: r.reference }), _jsx("span", { className: "num", children: money(r.total_cost) })] }), _jsxs("p", { className: "num text-xs text-muted", children: [formatDateTime(r.received_at, locale), r.invoice_number ? ` · ${r.invoice_number}` : ''] }), _jsx("ul", { className: "mt-2 space-y-1 text-xs", children: (r.items ?? []).map((it, i) => (_jsxs("li", { children: [pick(it, 'name', locale), " \u00B7 ", _jsx("span", { className: "num", children: formatQty(it.quantity, locale) }), it.lot_number && _jsxs("span", { className: "num font-mono text-muted", children: [" \u00B7 ", it.lot_number] }), it.expiry_date && _jsxs("span", { className: "num text-muted", children: [" \u00B7 ", formatDate(it.expiry_date, locale)] }), it.quantity_rejected > 0 && _jsxs("span", { className: "text-warning", children: [" \u00B7 ", d.purchasing.rejected, ": ", _jsx("span", { className: "num", children: formatQty(it.quantity_rejected, locale) }), it.rejection_reason ? ` (${it.rejection_reason})` : ''] })] }, i))) })] }, r.id))) })) })] })] }))] }));
}
