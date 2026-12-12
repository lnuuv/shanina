import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc, RpcError } from '@/lib/admin/rpc';
import { getStatuses } from '@/lib/admin/data';
import { displayPhone, formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Dl, Empty, Kpi, PageHeader, Panel, StatusPill } from '@/components/admin/ui';
import { ActionButton } from '@/components/admin/controls';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function CustomerPage({ params }) {
    const { locale, id } = await params;
    if (!isLocale(locale) || !UUID.test(id))
        notFound();
    const s = await requireRole(locale, 'staff');
    const d = getAdminDictionary(locale);
    let c;
    try {
        c = await rpc('admin_customer', { p_id: id });
    }
    catch (e) {
        if (e instanceof RpcError && e.key !== 'forbidden')
            notFound();
        throw e;
    }
    const [statuses, config] = await Promise.all([getStatuses(), getStoreConfig()]);
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    const statusName = Object.fromEntries(statuses.map((x) => [x.key, pick(x, 'name', locale)]));
    const Back = locale === 'ar' ? ArrowRight : ArrowLeft;
    const anonymized = c.phone.startsWith('deleted:');
    const sep = locale === 'ar' ? '، ' : ', ';
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { href: `/${locale}/admin/customers`, className: "mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink", children: [_jsx(Back, { size: 15, "aria-hidden": true }), " ", d.customers.title] }), _jsx(PageHeader, { title: c.full_name, subtitle: c.user_id ? d.customers.account : d.customers.guest, actions: s.can.admin && !anonymized ? _jsx(ActionButton, { op: "anonymizeCustomer", args: { p_customer_id: c.id }, confirm: `${d.customers.anonymize}\n${d.customers.anonymizeHint}\n${d.common.irreversible}`, className: "btn btn-ghost btn-sm text-danger", children: d.customers.anonymize }) : undefined }), _jsxs("div", { className: "mb-6 grid grid-cols-2 gap-4 md:grid-cols-4", children: [_jsx(Kpi, { label: d.customers.orders, value: formatNumber(c.stats.orders, locale), hint: c.stats.cancelled ? `${d.orders.cancelled}: ${c.stats.cancelled}` : undefined }), _jsx(Kpi, { label: d.customers.spent, value: money(c.stats.spent) }), _jsx(Kpi, { label: d.customers.average, value: money(c.stats.average) }), _jsx(Kpi, { label: d.customers.first, value: c.stats.first_order ? formatDate(c.stats.first_order, locale) : d.common.none })] }), _jsxs("div", { className: "grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]", children: [_jsx(Panel, { title: d.customers.orders, pad: false, children: c.orders.length === 0 ? _jsx(Empty, { text: d.orders.empty }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.orders.reference }), _jsx("th", { children: d.common.status }), _jsx("th", { className: "!text-end", children: d.common.items }), _jsx("th", { className: "!text-end", children: d.common.total }), _jsx("th", { children: d.orders.placed })] }) }), _jsx("tbody", { children: c.orders.map((o) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { href: `/${locale}/admin/orders/${o.id}`, className: "num font-medium hover:underline", children: o.reference }) }), _jsx("td", { children: _jsx(StatusPill, { status: o.status, label: statusName[o.status] ?? o.status }) }), _jsx("td", { className: "num text-end", children: formatNumber(o.items, locale) }), _jsxs("td", { className: "num text-end", children: [money(o.total), o.returned_total > 0 && _jsxs("span", { className: "block text-xs text-warning", children: ["\u2212 ", money(o.returned_total)] })] }), _jsx("td", { className: "num text-muted", children: formatDateTime(o.created_at, locale) })] }, o.id))) })] }) })) }), _jsxs("div", { className: "space-y-6", children: [_jsx(Panel, { title: d.orders.customer, children: _jsx(Dl, { rows: [
                                        [d.common.phone, anonymized ? d.common.none : _jsx("a", { href: `tel:${c.phone}`, className: "num ltr hover:underline", children: displayPhone(c.phone) }, "p")],
                                        [d.common.email, c.email ?? d.common.none],
                                        [d.common.created, _jsx("span", { className: "num", children: formatDate(c.created_at, locale) }, "c")],
                                    ] }) }), _jsx(Panel, { title: d.customers.addresses, children: c.addresses.length === 0 && c.recent_addresses.length === 0 ? _jsx("p", { className: "text-sm text-muted", children: d.common.none }) : (_jsxs("ul", { className: "space-y-2 text-sm", children: [c.addresses.map((a) => _jsx("li", { children: [a.label, a.line1, a.area, a.city].filter(Boolean).join(sep) }, a.id)), c.recent_addresses.map((a, i) => _jsx("li", { className: "text-ink-soft", children: [a.area, a.address].filter(Boolean).join(sep) }, i))] })) })] })] })] }));
}
