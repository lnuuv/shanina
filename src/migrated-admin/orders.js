import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { isLocale, pick } from '@/lib/i18n/config';
import { fmt } from '@/lib/i18n';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { getStatuses, one, withParams } from '@/lib/admin/data';
import { displayPhone, formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Empty, PageHeader, Pager, Panel, StatusPill, Tabs } from '@/components/admin/ui';
import { AutoRefresh, DateFilter, SearchBox, SelectFilter } from '@/components/admin/controls';
const PER = 30;
export default async function OrdersPage({ params, searchParams }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'team');
    const d = getAdminDictionary(locale);
    const sp = await searchParams;
    const page = Math.max(1, Number(one(sp.page)) || 1);
    const status = one(sp.status);
    const [res, statuses, config] = await Promise.all([
        rpc('admin_orders', { p: { q: one(sp.q), status, from: one(sp.from), to: one(sp.to), payment_status: one(sp.payment), limit: PER, offset: (page - 1) * PER } }),
        getStatuses(), getStoreConfig(),
    ]);
    const base = `/${locale}/admin/orders`;
    const currency = config?.settings.currency;
    const all = Object.values(res.status_counts).reduce((a, b) => a + b, 0);
    const name = Object.fromEntries(statuses.map((s) => [s.key, pick(s, 'name', locale)]));
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.orders.title, actions: _jsx(AutoRefresh, { realtime: "orders" }) }), _jsx(Tabs, { items: [
                    { href: withParams(base, sp, { status: null, page: null }), label: d.all, active: !status, count: all },
                    ...statuses.map((s) => ({ href: withParams(base, sp, { status: s.key, page: null }), label: name[s.key], active: status === s.key, count: res.status_counts[s.key] ?? 0 })),
                ] }), _jsxs("div", { className: "mb-4 flex flex-wrap items-center gap-3", children: [_jsx(SearchBox, { placeholder: d.orders.searchPlaceholder }), _jsx(SelectFilter, { param: "payment", label: d.orders.payment, options: [
                            ...Object.entries(d.orders.paymentStatus).map(([k, v]) => ({ value: k, label: v }))
                        ] }), _jsx(DateFilter, { param: "from", label: d.common.from }), _jsx(DateFilter, { param: "to", label: d.common.to })] }), _jsxs(Panel, { pad: false, children: [res.items.length === 0 ? _jsx(Empty, { text: d.orders.empty }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.orders.reference }), _jsx("th", { children: d.common.customer }), _jsx("th", { children: d.common.status }), _jsx("th", { children: d.orders.payment }), _jsx("th", { className: "!text-end", children: d.common.items }), _jsx("th", { className: "!text-end", children: d.common.total }), _jsx("th", { children: d.orders.placed })] }) }), _jsx("tbody", { children: res.items.map((o) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx(Link, { href: `${base}/${o.id}`, className: "num font-medium hover:underline", children: o.reference }), o.is_demo && _jsx("span", { className: "ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft", children: d.common.demo })] }), _jsxs("td", { children: [_jsx("span", { className: "block max-w-[14rem] truncate", children: o.customer_name }), _jsx("span", { className: "num ltr block text-xs text-muted", children: displayPhone(o.customer_phone) })] }), _jsx("td", { children: _jsx(StatusPill, { status: o.status, label: name[o.status] ?? o.status }) }), _jsx("td", { className: "text-xs", children: o.payment_method ? _jsxs("span", { children: [d.orders.method[o.payment_method] ?? o.payment_method, " \u00B7 ", _jsx("span", { className: o.payment_status === 'paid' ? 'text-success' : 'text-muted', children: d.orders.paymentStatus[o.payment_status] ?? o.payment_status })] }) : d.common.none }), _jsx("td", { className: "num text-end", children: formatNumber(o.items, locale) }), _jsx("td", { className: "num text-end font-medium", children: formatMoney(o.total, locale, currency) }), _jsx("td", { className: "num whitespace-nowrap text-muted", children: formatDateTime(o.created_at, locale) })] }, o.id))) })] }) })), _jsx(Pager, { page: page, pages: Math.ceil(res.total / PER), hrefFor: (n) => withParams(base, sp, { page: n }), labels: { prev: d.common.previous, next: d.common.next } })] }), _jsx("p", { className: "mt-3 text-xs text-muted", children: fmt(d.common.results, { n: res.total }) })] }));
}
