'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { pick } from '@/lib/i18n/config';
import { formatMoney } from '@/lib/format';
export function StatusChanger({ orderId, next }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const [note, setNote] = useState('');
    const [target, setTarget] = useState(null);
    if (!next.length)
        return _jsx("p", { className: "text-sm text-muted", children: d.orders.noNext });
    return (_jsxs("div", { className: "space-y-3", children: [_jsx("div", { className: "flex flex-wrap gap-2", children: next.map((s) => (_jsxs("button", { type: "button", disabled: busy, className: `btn btn-sm ${s.key === 'cancelled' ? 'btn-ghost text-danger' : 'btn-primary'}`, onClick: async () => {
                        if (s.key === 'cancelled' && !window.confirm(`${pick(s, 'name', locale)} — ${d.common.areYouSure}`))
                            return;
                        setTarget(s.key);
                        const ok = await run('changeOrderStatus', { p_order_id: orderId, p_status: s.key, p_note: note.trim() || null });
                        if (ok)
                            setNote('');
                        setTarget(null);
                    }, children: [busy && target === s.key && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.orders.moveTo, " ", pick(s, 'name', locale)] }, s.key))) }), _jsxs("label", { className: "block", children: [_jsx("span", { className: "a-label", children: d.orders.statusNote }), _jsx("input", { value: note, onChange: (e) => setNote(e.target.value), maxLength: 300, className: "input a-input" })] })] }));
}
export function NoteForm({ orderId }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [body, setBody] = useState('');
    return (_jsxs("form", { className: "space-y-2", onSubmit: async (e) => {
            e.preventDefault();
            if (!body.trim())
                return;
            if (await run('addOrderNote', { p_order_id: orderId, p_body: body.trim() }))
                setBody('');
        }, children: [_jsx("label", { className: "sr-only", htmlFor: "note-body", children: d.orders.addNote }), _jsx("textarea", { id: "note-body", value: body, onChange: (e) => setBody(e.target.value), rows: 3, maxLength: 2000, className: "input a-input min-h-20 py-2", placeholder: d.orders.internalHint }), _jsxs("button", { className: "btn btn-secondary btn-sm", disabled: busy || !body.trim(), children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.orders.addNote] })] }));
}
export function ReturnForm({ orderId, items }) {
    const { d, locale, currency } = useAdmin();
    const { run, busy } = useMutation();
    const [qty, setQty] = useState({});
    const [cond, setCond] = useState({});
    const [reason, setReason] = useState('');
    const [refund, setRefund] = useState('');
    const [requestId, setRequestId] = useState(() => crypto.randomUUID());
    const lines = items.filter((i) => i.quantity - i.returned_quantity > 0);
    const value = useMemo(() => lines.reduce((s, i) => s + (qty[i.id] ?? 0) * i.unit_price, 0), [lines, qty]);
    const selected = Object.values(qty).some((n) => n > 0);
    return (_jsxs("form", { className: "space-y-4", onSubmit: async (e) => {
            e.preventDefault();
            const payload = {
                order_id: orderId, client_request_id: requestId, reason: reason.trim(),
                items: lines.filter((i) => (qty[i.id] ?? 0) > 0).map((i) => ({ order_item_id: i.id, quantity: qty[i.id], condition: cond[i.id] ?? 'resellable' })),
                ...(refund.trim() ? { refund_amount: Number(refund) } : {}),
            };
            if (await run('processReturn', { payload })) {
                setQty({});
                setReason('');
                setRefund('');
                setRequestId(crypto.randomUUID());
            }
        }, children: [_jsx("p", { className: "text-sm text-muted", children: d.orders.returnHint }), _jsx("div", { className: "overflow-x-auto rounded-[var(--radius-sm)] border border-line", children: _jsxs("table", { className: "atable", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: d.common.items }), _jsx("th", { children: d.orders.returnQty }), _jsx("th", { children: d.orders.condition })] }) }), _jsx("tbody", { children: lines.map((i) => {
                                const max = i.quantity - i.returned_quantity;
                                return (_jsxs("tr", { children: [_jsxs("td", { children: [pick(i, 'name', locale), i.variant_name_en ? ` · ${pick(i, 'variant_name', locale)}` : '', _jsxs("span", { className: "num block text-xs text-muted", children: ["\u2264 ", max] })] }), _jsx("td", { children: _jsx("input", { type: "number", min: 0, max: max, step: 1, value: qty[i.id] ?? 0, "aria-label": `${d.orders.returnQty}: ${pick(i, 'name', locale)}`, onChange: (e) => setQty((q) => ({ ...q, [i.id]: Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))) })), className: "input a-input num w-20" }) }), _jsx("td", { children: _jsxs("select", { value: cond[i.id] ?? 'resellable', onChange: (e) => setCond((c) => ({ ...c, [i.id]: e.target.value })), className: "input a-input", "aria-label": d.orders.condition, children: [_jsx("option", { value: "resellable", children: d.orders.resellable }), _jsx("option", { value: "damaged", children: d.orders.damaged })] }) })] }, i.id));
                            }) })] }) }), _jsxs("div", { className: "grid gap-3 sm:grid-cols-2", children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.reason }), _jsx("input", { required: true, minLength: 2, value: reason, onChange: (e) => setReason(e.target.value), className: "input a-input" })] }), _jsxs("label", { children: [_jsxs("span", { className: "a-label", children: [d.orders.refundAmount, " (", d.common.optional, ")"] }), _jsx("input", { type: "number", min: 0, step: "0.001", value: refund, onChange: (e) => setRefund(e.target.value), placeholder: formatMoney(value, locale, currency), className: "input a-input num" }), _jsx("span", { className: "mt-1 block text-xs text-muted", children: d.orders.refundHint })] })] }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy || !selected || reason.trim().length < 2, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.orders.processReturn] })] }));
}
export function RefundButtons({ refundId }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [ref, setRef] = useState('');
    return (_jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2", children: [_jsx("input", { value: ref, onChange: (e) => setRef(e.target.value), placeholder: d.orders.refundRef, className: "input a-input !min-h-8 w-40 text-xs", "aria-label": d.orders.refundRef }), _jsx("button", { type: "button", disabled: busy, className: "btn btn-primary btn-sm", onClick: () => run('completeRefund', { p_refund_id: refundId, p_status: 'completed', p_reference: ref || null }), children: d.orders.completeRefund }), _jsx("button", { type: "button", disabled: busy, className: "btn btn-ghost btn-sm", onClick: () => run('completeRefund', { p_refund_id: refundId, p_status: 'failed', p_reference: ref || null }), children: d.orders.failRefund })] }));
}
