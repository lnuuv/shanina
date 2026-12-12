'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { Dialog } from './controls';
/** <input type="datetime-local"> works in the browser's zone; convert to/from ISO so the DB stores an exact instant. */
const toLocal = (iso) => {
    if (!iso)
        return '';
    const dt = new Date(iso);
    return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocal = (v) => (v ? new Date(String(v)).toISOString() : '');
export function DiscountDialog({ discount }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [type, setType] = useState(discount?.type ?? 'percent');
    return (_jsx(Dialog, { title: discount ? `${d.common.edit} · ${discount.code}` : d.promotions.new, trigger: (open) => discount
            ? _jsx("button", { type: "button", onClick: open, className: "icon-btn h-8 w-8", "aria-label": `${d.common.edit}: ${discount.code}`, children: _jsx(Pencil, { size: 15, "aria-hidden": true }) })
            : _jsxs("button", { type: "button", onClick: open, className: "btn btn-primary btn-sm", children: [_jsx(Plus, { size: 15, "aria-hidden": true }), d.promotions.new] }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const payload = {
                    id: discount?.id, code: f.get('code'), type, value: Number(f.get('value')), min_order: Number(f.get('min_order')) || 0,
                    starts_at: fromLocal(f.get('starts_at')), expires_at: fromLocal(f.get('expires_at')), max_uses: f.get('max_uses') ?? '',
                    max_uses_per_customer: f.get('max_uses_per_customer') ?? '', is_active: f.get('is_active') === 'on', is_public: f.get('is_public') === 'on',
                    promo_title_en: f.get('promo_title_en'), promo_title_ar: f.get('promo_title_ar'),
                };
                if (await run('saveDiscount', { payload }))
                    close();
            }, children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.code }), _jsx("input", { name: "code", required: true, pattern: "[A-Za-z0-9_-]{3,32}", dir: "ltr", defaultValue: discount?.code, className: "input a-input font-mono uppercase" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.type }), _jsxs("select", { value: type, onChange: (e) => setType(e.target.value), className: "input a-input", children: [_jsx("option", { value: "percent", children: d.promotions.percent }), _jsx("option", { value: "fixed", children: d.promotions.fixed })] })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.common.value, type === 'percent' ? ' (%)' : ''] }), _jsx("input", { name: "value", type: "number", required: true, min: "0.001", max: type === 'percent' ? 100 : undefined, step: type === 'percent' ? '0.01' : '0.001', defaultValue: discount?.value, className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.promotions.minOrder }), _jsx("input", { name: "min_order", type: "number", min: 0, step: "0.001", defaultValue: discount?.min_order ?? 0, className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.promotions.starts, " (", d.common.optional, ")"] }), _jsx("input", { name: "starts_at", type: "datetime-local", defaultValue: toLocal(discount?.starts_at ?? null), className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.promotions.expires, " (", d.common.optional, ")"] }), _jsx("input", { name: "expires_at", type: "datetime-local", defaultValue: toLocal(discount?.expires_at ?? null), className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.promotions.maxUses, " (", d.common.optional, ")"] }), _jsx("input", { name: "max_uses", type: "number", min: 1, defaultValue: discount?.max_uses ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.promotions.perCustomer, " (", d.common.optional, ")"] }), _jsx("input", { name: "max_uses_per_customer", type: "number", min: 1, defaultValue: discount?.max_uses_per_customer ?? '', className: "input a-input num" })] }), _jsxs("label", { className: "flex items-center gap-2 text-sm", children: [_jsx("input", { name: "is_active", type: "checkbox", defaultChecked: discount?.is_active ?? true, className: "h-4 w-4 accent-[var(--brand)]" }), d.common.active] }), _jsxs("label", { className: "flex items-center gap-2 text-sm", children: [_jsx("input", { name: "is_public", type: "checkbox", defaultChecked: discount?.is_public ?? false, className: "h-4 w-4 accent-[var(--brand)]" }), d.promotions.public] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.promotions.promoTitleEn }), _jsx("input", { name: "promo_title_en", dir: "ltr", defaultValue: discount?.promo_title_en ?? '', className: "input a-input" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.promotions.promoTitleAr }), _jsx("input", { name: "promo_title_ar", dir: "rtl", defaultValue: discount?.promo_title_ar ?? '', className: "input a-input" })] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
