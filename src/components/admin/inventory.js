'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Loader2, Lock, Unlock } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { Dialog } from './controls';
import { businessDate, formatDate, formatQty } from '@/lib/format';
// Dialog content mounts on open, so these resolve to the business day at that moment.
const today = () => businessDate();
const plusDays = (n) => businessDate(n);
/** Add stock: a new batch (lot + dates + cost) for batch-tracked items, otherwise a positive movement. */
export function ReceiveDialog({ item }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsx(Dialog, { title: d.inventory.receive, trigger: (open) => _jsx("button", { type: "button", onClick: open, className: "btn btn-primary btn-sm", children: d.inventory.receive }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const qty = Number(f.get('quantity'));
                const cost = String(f.get('unit_cost') ?? '').trim();
                const type = String(f.get('type'));
                const ok = item.track_batches
                    ? await run('addStockBatch', { p_inventory_id: item.id, p_quantity: qty, p_lot_number: f.get('lot') || null, p_production_date: f.get('production') || null,
                        p_expiry_date: f.get('expiry') || null, p_unit_cost: cost === '' ? null : Number(cost), p_reason: f.get('reason') || null, p_type: type })
                    : await run('adjustStock', { p_inventory_id: item.id, p_quantity: qty, p_type: type, p_reason: f.get('reason') || d.inventory.receive, p_batch_id: null, p_unit_cost: cost === '' ? null : Number(cost) });
                if (ok)
                    close();
            }, children: [_jsx("p", { className: "text-sm text-muted sm:col-span-2", children: d.inventory.receiveHint }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.common.quantity, " (", item.unit, ")"] }), _jsx("input", { name: "quantity", type: "number", min: "0.001", step: "any", required: true, className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.type }), _jsxs("select", { name: "type", className: "input a-input", defaultValue: "opening", children: [_jsx("option", { value: "opening", children: d.inventory.types.opening }), _jsx("option", { value: "adjustment", children: d.inventory.types.adjustment })] })] }), item.track_batches && _jsxs(_Fragment, { children: [_jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.inventory.lot, " (", d.common.optional, ")"] }), _jsx("input", { name: "lot", dir: "ltr", className: "input a-input font-mono text-sm" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.inventory.production }), _jsx("input", { name: "production", type: "date", defaultValue: today(), className: "input a-input num" })] }), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.inventory.expiry }), _jsx("input", { name: "expiry", type: "date", min: today(), required: !item.default_shelf_life_days, defaultValue: item.default_shelf_life_days ? plusDays(item.default_shelf_life_days) : '', className: "input a-input num" })] })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.inventory.cost, " (", d.common.optional, ")"] }), _jsx("input", { name: "unit_cost", type: "number", min: 0, step: "0.001", className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.common.reason, " (", d.common.optional, ")"] }), _jsx("input", { name: "reason", className: "input a-input" })] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
/** Write-off (expired / damaged), return to supplier, or a signed manual adjustment. Reason always required. */
export function AdjustDialog({ item, batches }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const [type, setType] = useState('waste_damaged');
    const live = batches.filter((b) => b.quantity > 0);
    return (_jsx(Dialog, { title: d.inventory.adjust, trigger: (open) => _jsx("button", { type: "button", onClick: open, className: "btn btn-secondary btn-sm", children: d.inventory.adjust }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const ok = await run('adjustStock', { p_inventory_id: item.id, p_quantity: Number(f.get('quantity')), p_type: type, p_reason: f.get('reason'),
                    p_batch_id: f.get('batch') || null, p_unit_cost: null });
                if (ok)
                    close();
            }, children: [_jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.common.type }), _jsx("select", { value: type, onChange: (e) => setType(e.target.value), className: "input a-input", children: ['waste_damaged', 'waste_expired', 'purchase_return', 'adjustment'].map((t) => _jsx("option", { value: t, children: d.inventory.types[t] }, t)) })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.common.quantity, " (", item.unit, ")", type === 'adjustment' ? ' ±' : ''] }), _jsx("input", { name: "quantity", type: "number", step: "any", min: type === 'adjustment' ? undefined : '0.001', required: true, className: "input a-input num" })] }), item.track_batches && (_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.inventory.lot }), _jsxs("select", { name: "batch", className: "input a-input", defaultValue: "", children: [_jsx("option", { value: "", children: d.inventory.fefo }), live.map((b) => _jsxs("option", { value: b.id, children: [b.lot_number, " \u00B7 ", formatQty(b.quantity, locale), b.expiry_date ? ` · ${formatDate(b.expiry_date, locale)}` : ''] }, b.id))] })] })), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.common.reason }), _jsx("input", { name: "reason", required: true, minLength: 2, className: "input a-input" })] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
export function CountDialog({ item, batches }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const live = batches.filter((b) => b.quantity > 0 || b.state !== 'empty');
    return (_jsx(Dialog, { title: d.inventory.count, trigger: (open) => _jsx("button", { type: "button", onClick: open, className: "btn btn-secondary btn-sm", children: d.inventory.count }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const ok = await run('countStock', { p_inventory_id: item.id, p_counted: Number(f.get('counted')), p_batch_id: f.get('batch') || null, p_reason: f.get('reason') || null });
                if (ok)
                    close();
            }, children: [item.track_batches && (_jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.inventory.lot }), _jsxs("select", { name: "batch", required: true, className: "input a-input", defaultValue: "", children: [_jsx("option", { value: "", disabled: true, children: "\u2014" }), live.map((b) => _jsxs("option", { value: b.id, children: [b.lot_number, " \u00B7 ", formatQty(b.quantity, locale), b.expiry_date ? ` · ${formatDate(b.expiry_date, locale)}` : ''] }, b.id))] })] })), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.inventory.counted, " (", item.unit, ")"] }), _jsx("input", { name: "counted", type: "number", min: 0, step: "any", required: true, className: "input a-input num" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.common.reason, " (", d.common.optional, ")"] }), _jsx("input", { name: "reason", className: "input a-input" })] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
export function BlockButton({ batch }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsxs("button", { type: "button", disabled: busy, className: "btn btn-ghost btn-sm", onClick: () => {
            if (batch.is_blocked) {
                run('setBatchBlock', { p_batch_id: batch.id, p_blocked: false, p_reason: null });
                return;
            }
            const reason = window.prompt(`${d.inventory.blockReason} — ${batch.lot_number}`);
            if (reason && reason.trim().length >= 2)
                run('setBatchBlock', { p_batch_id: batch.id, p_blocked: true, p_reason: reason.trim() });
        }, children: [batch.is_blocked ? _jsx(Unlock, { size: 14, "aria-hidden": true }) : _jsx(Lock, { size: 14, "aria-hidden": true }), batch.is_blocked ? d.inventory.unblock : d.inventory.block] }));
}
export function SettingsForm({ item }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [track, setTrack] = useState(item.track_stock);
    const [batches, setBatches] = useState(item.track_batches);
    return (_jsxs("form", { className: "grid gap-4 text-sm", onSubmit: async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await run('updateInventorySettings', { p_id: item.id, payload: {
                    track_stock: track, track_batches: track && batches, unit: f.get('unit'), low_stock_threshold: Number(f.get('threshold')) || 0,
                    default_shelf_life_days: f.get('shelf') ?? '', min_sale_shelf_days: Number(f.get('min_shelf')) || 0, expiry_alert_days: f.get('alert') ?? '',
                } });
        }, children: [_jsxs("label", { className: "flex items-center gap-2.5", children: [_jsx("input", { type: "checkbox", checked: track, onChange: (e) => setTrack(e.target.checked), className: "h-4 w-4 accent-[var(--brand)]" }), d.products.trackStock] }), _jsxs("label", { className: `flex items-center gap-2.5 ${track ? '' : 'opacity-50'}`, children: [_jsx("input", { type: "checkbox", disabled: !track, checked: track && batches, onChange: (e) => setBatches(e.target.checked), className: "h-4 w-4 accent-[var(--brand)]" }), d.products.trackBatches] }), _jsxs("div", { className: "grid grid-cols-2 gap-3", children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.unit }), _jsx("input", { name: "unit", dir: "ltr", defaultValue: item.unit, className: "input a-input" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.products.threshold }), _jsx("input", { name: "threshold", type: "number", min: 0, step: "any", defaultValue: item.low_stock_threshold, className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.products.shelfLife }), _jsx("input", { name: "shelf", type: "number", min: 1, defaultValue: item.default_shelf_life_days ?? '', className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.products.minShelf }), _jsx("input", { name: "min_shelf", type: "number", min: 0, defaultValue: item.min_sale_shelf_days, className: "input a-input num" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.products.alertDays }), _jsx("input", { name: "alert", type: "number", min: 0, defaultValue: item.expiry_alert_days ?? '', className: "input a-input num" })] })] }), _jsx("div", { children: _jsxs("button", { className: "btn btn-secondary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] }) })] }));
}
