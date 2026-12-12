'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useLocale } from '@/components/providers/locale';
import { formatMoney } from '@/lib/format';
export function Price({ value, compareAt, from, perKg, className = '' }) {
    const { locale, dict, currency } = useLocale();
    const onSale = compareAt != null && compareAt > value;
    return (_jsxs("span", { className: `num inline-flex flex-wrap items-baseline gap-x-2 ${className}`, children: [from && _jsx("span", { className: "text-xs font-medium text-muted", children: dict.product.from }), _jsx("span", { className: onSale ? 'text-danger' : undefined, children: formatMoney(value, locale, currency) }), perKg && _jsxs("span", { className: "text-xs font-medium text-muted", children: ["/ ", dict.product.perKg] }), onSale && _jsx("s", { className: "text-sm text-muted", "aria-label": "was", children: formatMoney(compareAt, locale, currency) })] }));
}
