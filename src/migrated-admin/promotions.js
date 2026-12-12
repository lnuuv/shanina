import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { formatDateTime, formatMoney, formatNumber } from '@/lib/format';
import { getStoreConfig } from '@/lib/data/catalog';
import { Empty, PageHeader, Panel, StatusPill } from '@/components/admin/ui';
import { DiscountDialog } from '@/components/admin/promotions';
export default async function PromotionsPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const [rows, config] = await Promise.all([rpc('admin_discounts'), getStoreConfig()]);
    const money = (n) => formatMoney(n, locale, config?.settings.currency);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.promotions.title, subtitle: d.promotions.subtitle, actions: _jsx(DiscountDialog, {}) }), _jsx(Panel, { pad: false, children: rows.length === 0 ? _jsx(Empty, { text: d.promotions.empty }) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.code }), _jsx("th", { className: "!text-end", children: d.common.value }), _jsx("th", { className: "!text-end", children: d.promotions.minOrder }), _jsxs("th", { children: [d.promotions.starts, " \u2192 ", d.promotions.expires] }), _jsx("th", { className: "!text-end", children: d.promotions.used }), _jsx("th", { children: d.common.status }), _jsx("th", {})] }) }), _jsx("tbody", { children: rows.map((r) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("span", { className: "num font-mono font-semibold", children: r.code }), r.is_public && (r.promo_title_en || r.promo_title_ar) && _jsx("span", { className: "block max-w-[16rem] truncate text-xs text-muted", children: pick({ name_en: r.promo_title_en ?? '', name_ar: r.promo_title_ar ?? r.promo_title_en ?? '' }, 'name', locale) })] }), _jsx("td", { className: "num text-end", children: r.type === 'percent' ? `${formatNumber(r.value, locale, 2).replace(/\.00$/, '')}%` : money(r.value) }), _jsx("td", { className: "num text-end", children: r.min_order > 0 ? money(r.min_order) : d.common.none }), _jsxs("td", { className: "num text-xs text-muted", children: [r.starts_at ? formatDateTime(r.starts_at, locale) : '…', " \u2192 ", r.expires_at ? formatDateTime(r.expires_at, locale) : '…'] }), _jsxs("td", { className: "num text-end", children: [formatNumber(r.used_count, locale), r.max_uses ? ` / ${formatNumber(r.max_uses, locale)}` : ''] }), _jsxs("td", { className: "space-x-1 whitespace-nowrap rtl:space-x-reverse", children: [_jsx(StatusPill, { status: r.live ? 'ok' : 'empty', label: r.live ? d.promotions.live : d.promotions.notLive }), r.is_public && _jsx(StatusPill, { status: "ordered", label: d.promotions.public })] }), _jsx("td", { className: "text-end", children: _jsx(DiscountDialog, { discount: r }) })] }, r.id))) })] }) })) })] }));
}
