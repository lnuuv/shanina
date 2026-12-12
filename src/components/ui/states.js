import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { PlugZap, SearchX } from 'lucide-react';
export function OfflineNotice({ dict }) {
    return (_jsxs("div", { className: "mx-auto max-w-xl rounded-[var(--radius-xl)] border border-dashed border-line-strong p-10 text-center", children: [_jsx("span", { className: "mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted", children: _jsx(PlugZap, { size: 24, "aria-hidden": true }) }), _jsx("h2", { className: "mt-5 font-display text-2xl", children: dict.states.offline }), _jsx("p", { className: "mt-2 text-ink-soft", children: dict.states.offlineHint })] }));
}
export function EmptyState({ title, hint, action, icon: Icon = SearchX }) {
    return (_jsxs("div", { className: "mx-auto flex max-w-md flex-col items-center py-16 text-center", children: [_jsx("span", { className: "grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted", children: _jsx(Icon, { size: 26, "aria-hidden": true }) }), _jsx("h2", { className: "mt-5 font-display text-2xl", children: title }), hint && _jsx("p", { className: "mt-2 text-ink-soft", children: hint }), action && _jsx(Link, { href: action.href, className: "btn btn-secondary mt-6", children: action.label })] }));
}
