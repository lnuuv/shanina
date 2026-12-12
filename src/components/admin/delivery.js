'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { Dialog } from './controls';
import { pick } from '@/lib/i18n/config';
const NEXT = { new: 'confirmed', confirmed: 'packed', packed: 'shipped', shipped: 'delivered' };
export function AdvanceButton({ orderId, status, label }) {
    const { run, busy } = useMutation();
    const next = NEXT[status];
    if (!next)
        return null;
    return (_jsxs("button", { type: "button", disabled: busy, className: "btn btn-secondary btn-sm w-full justify-center", onClick: () => run('changeOrderStatus', { p_order_id: orderId, p_status: next, p_note: null }), children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), label] }));
}
export function ZoneDialog({ zone }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsx(Dialog, { title: zone ? `${d.common.edit} · ${pick(zone, 'name', locale)}` : d.delivery.newZone, trigger: (open) => zone
            ? _jsx("button", { type: "button", onClick: open, className: "icon-btn h-8 w-8", "aria-label": `${d.common.edit}: ${zone.name_en}`, children: _jsx(Pencil, { size: 15, "aria-hidden": true }) })
            : _jsxs("button", { type: "button", onClick: open, className: "btn btn-primary btn-sm", children: [_jsx(Plus, { size: 15, "aria-hidden": true }), d.delivery.newZone] }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const num = (k) => { const v = String(f.get(k) ?? '').trim(); return v === '' ? null : Number(v); };
                const payload = {
                    id: zone?.id, name_en: f.get('name_en'), name_ar: f.get('name_ar'),
                    areas: String(f.get('areas') ?? '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean),
                    fee: num('fee') ?? 0, min_order: num('min_order') ?? 0, free_delivery_over: num('free_delivery_over') ?? '',
                    estimated_minutes: num('estimated_minutes') ?? '', is_active: f.get('is_active') === 'on', sort_order: num('sort_order') ?? 0,
                };
                if (await run('saveDeliveryZone', { payload }))
                    close();
            }, children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.nameEn }), _jsx("input", { name: "name_en", required: true, defaultValue: zone?.name_en, className: "input a-input", dir: "ltr" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.nameAr }), _jsx("input", { name: "name_ar", required: true, defaultValue: zone?.name_ar, className: "input a-input", dir: "rtl" })] }), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.delivery.areas }), _jsx("textarea", { name: "areas", rows: 2, defaultValue: zone?.areas.join(', '), className: "input a-input min-h-16 py-2" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.delivery.fee }), _jsx("input", { name: "fee", type: "number", min: 0, step: "0.001", required: true, defaultValue: zone?.fee ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.delivery.minOrder }), _jsx("input", { name: "min_order", type: "number", min: 0, step: "0.001", defaultValue: zone?.min_order ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.delivery.freeOver, " (", d.common.optional, ")"] }), _jsx("input", { name: "free_delivery_over", type: "number", min: 0, step: "0.001", defaultValue: zone?.free_delivery_over ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.delivery.eta, " (", d.common.optional, ")"] }), _jsx("input", { name: "estimated_minutes", type: "number", min: 0, step: 5, defaultValue: zone?.estimated_minutes ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.sortOrder }), _jsx("input", { name: "sort_order", type: "number", step: 1, defaultValue: zone?.sort_order ?? 0, className: "input a-input num" })] }), _jsxs("label", { className: "flex items-center gap-2 self-end pb-2 text-sm", children: [_jsx("input", { name: "is_active", type: "checkbox", defaultChecked: zone?.is_active ?? true, className: "h-4 w-4 accent-[var(--brand)]" }), d.common.active] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
export function DeleteZone({ zone }) {
    const { d, locale, toast } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsx("button", { type: "button", disabled: busy, className: "btn btn-ghost btn-sm text-danger", onClick: async () => {
            if (!window.confirm(`${d.delivery.deleteZone}: ${pick(zone, 'name', locale)}\n${d.common.areYouSure}`))
                return;
            const res = await run('deleteDeliveryZone', { p_id: zone.id }, { success: false });
            if (res)
                toast(res.data === 'deleted' ? d.common.saved : d.delivery.zoneInUse);
        }, children: d.common.delete }));
}
export function OrderTypeRow({ t }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const [fee, setFee] = useState(String(t.fee));
    const [min, setMin] = useState(String(t.min_order));
    const dirty = fee !== String(t.fee) || min !== String(t.min_order);
    return (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("span", { className: "font-medium", children: pick(t, 'name', locale) }), t.needs_address && _jsx("span", { className: "block text-xs text-muted", children: d.delivery.needsAddress })] }), _jsx("td", { children: _jsx("input", { "aria-label": `${d.delivery.fee}: ${pick(t, 'name', locale)}`, type: "number", min: 0, step: "0.001", value: fee, onChange: (e) => setFee(e.target.value), className: "input a-input num !min-h-9 w-28" }) }), _jsx("td", { children: _jsx("input", { "aria-label": `${d.delivery.minOrder}: ${pick(t, 'name', locale)}`, type: "number", min: 0, step: "0.001", value: min, onChange: (e) => setMin(e.target.value), className: "input a-input num !min-h-9 w-28" }) }), _jsx("td", { children: _jsxs("label", { className: "inline-flex items-center gap-2 text-sm", children: [_jsx("input", { type: "checkbox", checked: t.is_enabled, disabled: busy, className: "h-4 w-4 accent-[var(--brand)]", onChange: (e) => run('saveOrderType', { payload: { key: t.key, is_enabled: e.target.checked } }) }), t.is_enabled ? d.common.enabled : d.common.inactive] }) }), _jsx("td", { className: "text-end", children: _jsx("button", { type: "button", disabled: !dirty || busy, className: "btn btn-secondary btn-sm", onClick: () => run('saveOrderType', { payload: { key: t.key, fee: Number(fee) || 0, min_order: Number(min) || 0 } }), children: d.common.save }) })] }));
}
