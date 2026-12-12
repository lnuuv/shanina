import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { AlertTriangle, Coins, FileBarChart, PackageX, ShieldAlert } from 'lucide-react';
import { isLocale, pick } from '@/lib/i18n/config';
import { fmt } from '@/lib/i18n';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { one, withParams } from '@/lib/admin/data';
import { daysUntil, formatDate, formatMoney, formatNumber, formatQty } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Empty, Kpi, PageHeader, Panel, Tabs } from '@/components/admin/ui';
import { ActionButton, SearchBox } from '@/components/admin/controls';
import { ProductVisual } from '@/components/product/product-visual';
const FILTERS = ['low', 'expiring', 'tracked', 'untracked'];
export default async function InventoryPage({ params, searchParams }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    const s = await requireRole(locale, 'team');
    const d = getAdminDictionary(locale);
    const sp = await searchParams;
    const filter = one(sp.filter);
    const [res, config] = await Promise.all([rpc('admin_inventory', { p: { q: one(sp.q), filter } }), getStoreConfig()]);
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    const base = `/${locale}/admin/inventory`;
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.inventory.title, subtitle: d.inventory.subtitle, actions: _jsxs(_Fragment, { children: [_jsxs(Link, { href: `${base}/report`, className: "btn btn-ghost btn-sm", children: [_jsx(FileBarChart, { size: 15, "aria-hidden": true }), d.inventory.report] }), s.can.warehouse && res.summary.expired_batches > 0 && (_jsx(ActionButton, { op: "writeOffExpired", args: {}, confirm: d.inventory.writeOffExpired, success: d.inventory.writeOffDone, children: d.inventory.writeOffExpired }))] }) }), _jsxs("div", { className: "mb-6 grid grid-cols-2 gap-4 md:grid-cols-4", children: [_jsx(Kpi, { label: d.inventory.summaryValue, value: money(res.summary.stock_value), icon: Coins, hint: fmt(d.inventory.trackedItems, { n: res.summary.tracked_items }) }), _jsx(Kpi, { label: d.inventory.atRisk, value: money(res.summary.value_at_risk), icon: ShieldAlert, tone: res.summary.value_at_risk > 0 ? 'warn' : undefined }), _jsx(Kpi, { label: d.inventory.lowItems, value: formatNumber(res.summary.low_stock, locale), icon: AlertTriangle, tone: res.summary.low_stock > 0 ? 'warn' : undefined }), _jsx(Kpi, { label: `${d.inventory.expiringBatches} / ${d.inventory.expiredBatches}`, value: `${formatNumber(res.summary.expiring_batches, locale)} / ${formatNumber(res.summary.expired_batches, locale)}`, icon: PackageX, tone: res.summary.expired_batches > 0 ? 'warn' : undefined })] }), _jsx(Tabs, { items: [{ href: withParams(base, sp, { filter: null }), label: d.inventory.filters.all, active: !filter },
                    ...FILTERS.map((f) => ({ href: withParams(base, sp, { filter: f }), label: d.inventory.filters[f], active: filter === f }))] }), _jsx("div", { className: "mb-4 max-w-sm", children: _jsx(SearchBox, { placeholder: d.inventory.searchPlaceholder }) }), _jsx(Panel, { pad: false, children: res.items.length === 0 ? _jsx(Empty, { text: d.inventory.empty }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.name }), _jsx("th", { className: "!text-end", children: d.inventory.onHand }), _jsx("th", { className: "!text-end", children: d.inventory.sellable }), _jsx("th", { className: "!text-end", children: d.products.threshold }), _jsx("th", { className: "!text-end", children: d.inventory.value }), _jsx("th", { children: d.inventory.nextExpiry }), _jsx("th", { className: "!text-end", children: d.inventory.batches })] }) }), _jsx("tbody", { children: res.items.map((i) => (_jsxs("tr", { className: i.archived ? 'opacity-60' : '', children: [_jsx("td", { children: _jsxs(Link, { href: `${base}/${i.inventory_id}`, className: "flex items-center gap-3", children: [_jsx("span", { className: "h-10 w-10 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2", children: _jsx(ProductVisual, { visual: i.visual, size: "thumb" }) }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block truncate font-medium hover:underline", children: pick(i, 'name', locale) }), _jsxs("span", { className: "num block text-xs text-muted", children: [i.sku ?? '—', " \u00B7 ", i.unit, !i.track_stock ? ` · ${d.inventory.filters.untracked}` : ''] })] })] }) }), _jsx("td", { className: "num text-end", children: i.track_stock ? formatQty(i.quantity, locale) : d.common.none }), _jsx("td", { className: `num text-end font-medium ${i.low ? 'text-warning' : ''}`, children: i.track_stock ? formatQty(i.sellable, locale) : d.common.none }), _jsx("td", { className: "num text-end text-muted", children: i.track_stock ? formatQty(i.threshold, locale) : d.common.none }), _jsx("td", { className: "num text-end", children: i.track_stock ? money(i.stock_value) : d.common.none }), _jsx("td", { className: "num", children: i.next_expiry ? _jsx("span", { className: daysUntil(i.next_expiry) < 0 ? 'text-danger' : i.expiring > 0 ? 'text-warning' : '', children: formatDate(i.next_expiry, locale) }) : _jsx("span", { className: "text-muted", children: d.common.none }) }), _jsx("td", { className: "num text-end", children: i.track_batches ? formatNumber(i.batches, locale) : d.common.none })] }, i.inventory_id))) })] }) })) })] }));
}
