import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { one, withParams } from '@/lib/admin/data';
import { businessDate, formatDate, formatMoney, formatNumber, formatQty } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Empty, Kpi, PageHeader, Panel, Tabs } from '@/components/admin/ui';
import { DateFilter } from '@/components/admin/controls';
import { BarList, ColumnChart } from '@/components/admin/charts';
const RANGES = ['7', '30', '90', '365'];
export default async function AnalyticsPage({ params, searchParams }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const sp = await searchParams;
    const custom = one(sp.from) && one(sp.to);
    const range = RANGES.includes(one(sp.range) ?? '') ? one(sp.range) : '30';
    const to = custom ? one(sp.to) : businessDate();
    const from = custom ? one(sp.from) : businessDate(1 - Number(range));
    const [a, config] = await Promise.all([rpc('admin_analytics', { p_from: from, p_to: to }), getStoreConfig()]);
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    const base = `/${locale}/admin/analytics`;
    // Long periods read better by month than as hundreds of hairline columns.
    const monthly = a.daily.length > 120;
    const series = monthly
        ? Object.values(a.daily.reduce((acc, p) => {
            const k = p.day.slice(0, 7);
            acc[k] ??= { key: k, orders: 0, revenue: 0 };
            acc[k].orders += p.orders;
            acc[k].revenue += Number(p.revenue);
            return acc;
        }, {})).map((m) => ({
            label: `${formatDate(`${m.key}-01`, locale, { month: 'long', year: 'numeric' })} · ${formatNumber(m.orders, locale)} ${d.analytics.orders}`,
            short: formatDate(`${m.key}-01`, locale, { month: 'short' }), value: m.revenue, display: money(m.revenue)
        }))
        : a.daily.map((p) => ({
            label: `${formatDate(p.day, locale, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatNumber(p.orders, locale)} ${d.analytics.orders}`,
            short: formatDate(p.day, locale, { day: 'numeric', month: 'numeric' }), value: Number(p.revenue), display: money(p.revenue)
        }));
    const hours = Array.from({ length: 24 }, (_, h) => {
        const n = a.by_hour.find((x) => x.hour === h)?.orders ?? 0;
        return { label: `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`, short: String(h), value: n, display: formatNumber(n, locale) };
    });
    const methodName = (k) => d.orders.method[k] ?? k;
    const typeName = (k) => { const t = config?.order_types.find((x) => x.key === k); return t ? pick(t, 'name', locale) : k; };
    const wasteValue = a.inventory.waste.reduce((s, w) => s + Number(w.value), 0);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.analytics.title, subtitle: `${d.analytics.subtitle} · ${formatDate(from, locale)} – ${formatDate(to, locale)}` }), _jsxs("div", { className: "mb-6 flex flex-wrap items-end justify-between gap-3", children: [_jsx(Tabs, { items: RANGES.map((r) => ({ href: withParams(base, {}, { range: r === '30' ? null : r }), label: d.analytics.ranges[r], active: !custom && range === r })) }), _jsxs("div", { className: "mb-5 flex flex-wrap gap-3", children: [_jsx(DateFilter, { param: "from", label: d.common.from, fallback: from }), _jsx(DateFilter, { param: "to", label: d.common.to, fallback: to })] })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4 md:grid-cols-4", children: [_jsx(Kpi, { label: d.analytics.revenue, value: money(a.summary.revenue) }), _jsx(Kpi, { label: d.analytics.orders, value: formatNumber(a.summary.orders, locale), hint: a.summary.cancelled ? `${d.analytics.cancelled}: ${formatNumber(a.summary.cancelled, locale)}` : undefined }), _jsx(Kpi, { label: d.analytics.aov, value: money(a.summary.average_order_value) }), _jsx(Kpi, { label: d.analytics.customers, value: formatNumber(a.summary.customers, locale) }), _jsx(Kpi, { label: d.analytics.units, value: formatNumber(a.summary.units, locale) }), _jsx(Kpi, { label: d.analytics.discounts, value: money(a.summary.discounts) }), _jsx(Kpi, { label: d.analytics.fees, value: money(a.summary.fees) }), _jsx(Kpi, { label: d.analytics.returns, value: money(a.summary.returns), tone: a.summary.returns > 0 ? 'warn' : undefined })] }), _jsx(Panel, { title: monthly ? d.analytics.monthly : d.analytics.daily, className: "mt-6", children: _jsx(ColumnChart, { title: monthly ? d.analytics.monthly : d.analytics.daily, data: series, height: 240, tableLabel: d.common.tableView, emptyText: d.analytics.noData }) }), _jsxs("div", { className: "mt-6 grid gap-6 xl:grid-cols-2", children: [_jsx(Panel, { title: d.analytics.byHour, children: _jsx(ColumnChart, { title: d.analytics.byHour, data: hours, height: 200, tableLabel: d.common.tableView, emptyText: d.analytics.noData }) }), _jsx(Panel, { title: d.analytics.topProducts, children: _jsx(BarList, { emptyText: d.analytics.noData, rows: [...a.top_products].sort((x, y) => Number(y.revenue) - Number(x.revenue)).map((p) => ({ label: pick(p, 'name', locale), value: Number(p.revenue), display: `${money(p.revenue)} · ${formatNumber(p.quantity, locale)}` })) }) }), _jsx(Panel, { title: d.analytics.byCategory, children: _jsx(BarList, { emptyText: d.analytics.noData, rows: a.by_category.map((c) => ({ label: pick(c, 'name', locale), value: Number(c.revenue), display: money(c.revenue) })) }) }), _jsxs(Panel, { title: `${d.analytics.byPayment} · ${d.analytics.byType}`, children: [_jsx(BarList, { emptyText: d.analytics.noData, rows: [
                                    ...a.by_payment.map((p) => ({ label: methodName(p.key), value: Number(p.revenue), display: `${money(p.revenue)} · ${formatNumber(p.orders, locale)}` })),
                                ] }), _jsx("div", { className: "mt-5 border-t border-line pt-5", children: _jsx(BarList, { emptyText: d.analytics.noData, rows: a.by_order_type.map((t) => ({ label: typeName(t.key), value: Number(t.revenue), display: `${money(t.revenue)} · ${formatNumber(t.orders, locale)}` })) }) })] })] }), _jsx(Panel, { title: `${d.analytics.waste} · ${money(wasteValue)}`, pad: false, className: "mt-6", children: a.inventory.waste.length === 0 ? _jsx(Empty, { text: d.analytics.noData }) : (_jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.name }), _jsx("th", { children: d.common.type }), _jsx("th", { className: "!text-end", children: d.common.quantity }), _jsx("th", { className: "!text-end", children: d.common.value })] }) }), _jsx("tbody", { children: a.inventory.waste.map((w, i) => _jsxs("tr", { children: [_jsx("td", { children: pick(w, 'name', locale) }), _jsx("td", { children: d.inventory.types[w.type] ?? w.type }), _jsx("td", { className: "num text-end", children: formatQty(w.quantity, locale) }), _jsx("td", { className: "num text-end", children: money(w.value) })] }, i)) })] })) })] }));
}
