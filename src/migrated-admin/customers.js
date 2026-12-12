import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { one, withParams } from '@/lib/admin/data';
import { displayPhone, formatDate, formatMoney, formatNumber } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Empty, PageHeader, Pager, Panel } from '@/components/admin/ui';
import { SearchBox } from '@/components/admin/controls';
const PER = 40;
export default async function CustomersPage({ params, searchParams }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'staff');
    const d = getAdminDictionary(locale);
    const sp = await searchParams;
    const page = Math.max(1, Number(one(sp.page)) || 1);
    const [res, config] = await Promise.all([rpc('admin_customers', { p: { q: one(sp.q), limit: PER, offset: (page - 1) * PER } }), getStoreConfig()]);
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    const base = `/${locale}/admin/customers`;
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.customers.title, subtitle: `${formatNumber(res.total, locale)}` }), _jsx("div", { className: "mb-4 max-w-sm", children: _jsx(SearchBox, { placeholder: d.customers.searchPlaceholder }) }), _jsxs(Panel, { pad: false, children: [res.items.length === 0 ? _jsx(Empty, { text: d.customers.empty }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.name }), _jsx("th", { children: d.common.phone }), _jsx("th", { children: d.customers.account }), _jsx("th", { className: "!text-end", children: d.customers.orders }), _jsx("th", { className: "!text-end", children: d.customers.spent }), _jsx("th", { children: d.customers.lastOrder })] }) }), _jsx("tbody", { children: res.items.map((c) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx(Link, { href: `${base}/${c.id}`, className: "font-medium hover:underline", children: c.full_name }), c.is_demo && _jsx("span", { className: "ms-2 rounded bg-surface-3 px-1.5 text-[0.65rem] uppercase text-ink-soft", children: d.common.demo }), c.email && _jsx("span", { className: "block text-xs text-muted", children: c.email })] }), _jsx("td", { className: "num ltr whitespace-nowrap", children: displayPhone(c.phone) }), _jsx("td", { className: "text-ink-soft", children: c.has_account ? d.customers.account : d.customers.guest }), _jsx("td", { className: "num text-end", children: formatNumber(c.orders, locale) }), _jsx("td", { className: "num text-end", children: money(c.spent) }), _jsx("td", { className: "num", children: c.last_order ? formatDate(c.last_order, locale) : d.common.none })] }, c.id))) })] }) })), _jsx(Pager, { page: page, pages: Math.ceil(res.total / PER), hrefFor: (n) => withParams(base, sp, { page: n }), labels: { prev: d.common.previous, next: d.common.next } })] })] }));
}
