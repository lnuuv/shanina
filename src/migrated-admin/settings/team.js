import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { isServiceConfigured } from '@/lib/supabase/service';
import { formatDateTime } from '@/lib/format';
import { Empty, PageHeader, Panel } from '@/components/admin/ui';
import { AddMember, RoleEditor } from '@/components/admin/team';
export default async function TeamPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    const s = await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const [staff, audit] = await Promise.all([rpc('admin_staff'), rpc('admin_audit_log', { p: {} })]);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.team.title, subtitle: d.team.subtitle, actions: _jsx(AddMember, { serviceReady: isServiceConfigured() }) }), _jsx(Panel, { pad: false, children: _jsx("ul", { className: "divide-y divide-line", children: staff.map((m) => (_jsxs("li", { className: "flex flex-wrap items-center justify-between gap-4 px-5 py-4", children: [_jsxs("div", { className: "min-w-0", children: [_jsxs("p", { className: "font-medium", children: [m.full_name || m.email, m.user_id === s.userId && _jsx("span", { className: "ms-2 rounded bg-surface-3 px-1.5 text-xs text-ink-soft", children: d.team.you })] }), _jsxs("p", { className: "truncate text-xs text-muted", children: [m.email, " \u00B7 ", d.team.lastSignIn, ": ", _jsx("span", { className: "num", children: m.last_sign_in_at ? formatDateTime(m.last_sign_in_at, locale) : d.team.never })] })] }), _jsx(RoleEditor, { userId: m.user_id, roles: m.roles ?? [], self: m.user_id === s.userId })] }, m.user_id))) }) }), _jsx(Panel, { title: d.team.activity, pad: false, className: "mt-6", children: audit.length === 0 ? _jsx(Empty, { text: d.common.empty }) : (_jsx("div", { className: "max-h-[28rem] overflow-auto", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.date }), _jsx("th", { children: d.team.table }), _jsx("th", { children: d.team.action }), _jsx("th", { children: d.team.by })] }) }), _jsx("tbody", { children: audit.map((a) => (_jsxs("tr", { children: [_jsx("td", { className: "num whitespace-nowrap text-xs text-muted", children: formatDateTime(a.changed_at, locale) }), _jsx("td", { className: "font-mono text-xs", children: a.table_name }), _jsx("td", { className: "text-xs uppercase tracking-wide", children: a.action }), _jsx("td", { className: "text-xs", children: a.by ?? d.orders.systemChange })] }, a.id))) })] }) })) })] }));
}
