import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { Inbox } from 'lucide-react';
export function PageHeader({ title, subtitle, actions, children }) {
    return (_jsxs("header", { className: "mb-6 flex flex-wrap items-end justify-between gap-4", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("h1", { className: "text-2xl font-semibold tracking-tight md:text-[1.7rem]", children: title }), subtitle && _jsx("p", { className: "mt-1 text-sm text-muted", children: subtitle }), children] }), actions && _jsx("div", { className: "flex flex-wrap items-center gap-2 no-print", children: actions })] }));
}
export function Panel({ title, action, children, className = '', pad = true, id }) {
    return (_jsxs("section", { id: id, className: `card overflow-hidden ${className}`, "aria-label": typeof title === 'string' ? title : undefined, children: [(title || action) && (_jsxs("div", { className: "flex items-center justify-between gap-3 border-b border-line px-5 py-3.5", children: [title && _jsx("h2", { className: "text-[0.95rem] font-semibold", children: title }), action && _jsx("div", { className: "text-sm", children: action })] })), _jsx("div", { className: pad ? 'p-5' : '', children: children })] }));
}
export function Kpi({ label, value, hint, icon: Icon, tone }) {
    return (_jsxs("div", { className: "card p-5", children: [_jsxs("div", { className: "flex items-center justify-between gap-2 text-sm text-muted", children: [_jsx("span", { children: label }), Icon && _jsx(Icon, { size: 16, "aria-hidden": true, className: tone === 'warn' ? 'text-warning' : 'opacity-60' })] }), _jsx("p", { className: "num mt-3 whitespace-nowrap text-[1.6rem] font-semibold leading-none tracking-tight [font-variant-numeric:normal]", children: value }), hint && _jsx("p", { className: "mt-2 text-xs text-muted", children: hint })] }));
}
const STATUS_TONE = {
    new: 'bg-[#e6effa] text-[#1f4f87] dark:bg-[#1c3550] dark:text-[#9cc4f0]',
    confirmed: 'bg-[#eef3e2] text-[#4b5d16] dark:bg-[#2a3416] dark:text-[#c5d98d]',
    packed: 'bg-[#f6eedd] text-[#7a5414] dark:bg-[#3a2d12] dark:text-[#e8c47c]',
    shipped: 'bg-[#efe8f7] text-[#5a3a86] dark:bg-[#2f2440] dark:text-[#c9b2ea]',
    delivered: 'bg-success-soft text-success',
    cancelled: 'bg-danger-soft text-danger',
    returned: 'bg-surface-3 text-ink-soft',
    draft: 'bg-surface-3 text-ink-soft', ordered: 'bg-[#e6effa] text-[#1f4f87] dark:bg-[#1c3550] dark:text-[#9cc4f0]',
    partially_received: 'bg-[#f6eedd] text-[#7a5414] dark:bg-[#3a2d12] dark:text-[#e8c47c]', received: 'bg-success-soft text-success',
    pending: 'bg-warning-soft text-warning', paid: 'bg-success-soft text-success', failed: 'bg-danger-soft text-danger',
    refunded: 'bg-surface-3 text-ink-soft', partially_refunded: 'bg-surface-3 text-ink-soft', voided: 'bg-surface-3 text-ink-soft',
    completed: 'bg-success-soft text-success',
    ok: 'bg-success-soft text-success', expiring: 'bg-warning-soft text-warning', expiring_soon: 'bg-warning-soft text-warning',
    expires_today: 'bg-warning-soft text-warning', unsellable: 'bg-warning-soft text-warning', expired: 'bg-danger-soft text-danger', blocked: 'bg-danger-soft text-danger', empty: 'bg-surface-3 text-ink-soft',
};
export function StatusPill({ status, label }) {
    return (_jsxs("span", { className: `inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ${STATUS_TONE[status] ?? 'bg-surface-3 text-ink-soft'}`, children: [_jsx("span", { "aria-hidden": true, className: "h-1.5 w-1.5 rounded-full bg-current opacity-80" }), label] }));
}
export function Empty({ text, icon: Icon = Inbox, action }) {
    return (_jsxs("div", { className: "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center text-sm text-muted", children: [_jsx(Icon, { size: 26, "aria-hidden": true, className: "opacity-50" }), _jsx("p", { className: "max-w-xs", children: text }), action && _jsx(Link, { className: "btn btn-secondary btn-sm", href: action.href, children: action.label })] }));
}
export function Tabs({ items }) {
    return (_jsx("nav", { className: "-mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-line px-1 scrollbar-none", children: items.map((t) => (_jsxs(Link, { href: t.href, "aria-current": t.active ? 'page' : undefined, scroll: false, className: `relative flex h-10 shrink-0 items-center gap-2 px-3 text-sm transition-colors ${t.active ? 'font-semibold text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand' : 'text-muted hover:text-ink'}`, children: [t.label, t.count != null && _jsx("span", { className: "num rounded-full bg-surface-2 px-1.5 text-[0.7rem] text-ink-soft", children: t.count })] }, t.href))) }));
}
export function Dl({ rows }) {
    return (_jsx("dl", { className: "grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm", children: rows.map(([k, v], i) => _jsxs("div", { className: "contents", children: [_jsx("dt", { className: "text-muted", children: k }), _jsx("dd", { className: "min-w-0 break-words", children: v })] }, i)) }));
}
export function Pager({ page, pages, hrefFor, labels }) {
    if (pages <= 1)
        return null;
    return (_jsxs("div", { className: "flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm", children: [_jsxs("span", { className: "num text-muted", children: [page, " / ", pages] }), _jsxs("div", { className: "flex gap-2", children: [page > 1 ? _jsx(Link, { className: "btn btn-secondary btn-sm", href: hrefFor(page - 1), children: labels.prev }) : _jsx("button", { type: "button", disabled: true, className: "btn btn-secondary btn-sm disabled:opacity-40", children: labels.prev }), page < pages ? _jsx(Link, { className: "btn btn-secondary btn-sm", href: hrefFor(page + 1), children: labels.next }) : _jsx("button", { type: "button", disabled: true, className: "btn btn-secondary btn-sm disabled:opacity-40", children: labels.next })] })] }));
}
