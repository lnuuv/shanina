'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Minus, Plus } from 'lucide-react';
import { useLocale } from '@/components/providers/locale';
export function QuantityStepper({ value, onChange, max = 50, size = 'md', label }) {
    const { dict } = useLocale();
    const h = size === 'sm' ? 'h-9' : 'h-12';
    const w = size === 'sm' ? 'w-9' : 'w-12';
    return (_jsxs("div", { className: `inline-flex ${h} items-center rounded-full border border-line-strong bg-surface`, role: "group", "aria-label": label, children: [_jsx("button", { type: "button", className: `grid ${h} ${w} place-items-center rounded-full transition hover:bg-surface-2 disabled:opacity-40`, onClick: () => onChange(value - 1), disabled: value <= 1, "aria-label": dict.actions.decrease, children: _jsx(Minus, { size: 16, "aria-hidden": true }) }), _jsx("output", { className: "num min-w-8 text-center font-semibold", "aria-live": "polite", children: value }), _jsx("button", { type: "button", className: `grid ${h} ${w} place-items-center rounded-full transition hover:bg-surface-2 disabled:opacity-40`, onClick: () => onChange(value + 1), disabled: value >= max, "aria-label": dict.actions.increase, children: _jsx(Plus, { size: 16, "aria-hidden": true }) })] }));
}
