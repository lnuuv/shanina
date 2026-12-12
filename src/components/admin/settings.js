'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
/**
 * One settings key, edited as a form. The saved object is the stored value with only these fields replaced,
 * so keys this form does not show (colors, prefixes, …) are preserved.
 */
export function SettingsSection({ settingKey, value, fields, note }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const next = { ...(value ?? {}) };
            for (const fl of fields) {
                if (fl.disabled)
                    continue;
                const raw = f.get(fl.name);
                if (fl.type === 'checkbox')
                    next[fl.name] = raw === 'on';
                else if (fl.type === 'number')
                    next[fl.name] = raw === '' || raw == null ? null : Number(raw);
                else if (fl.type === 'percent')
                    next[fl.name] = raw === '' || raw == null ? 0 : Math.round(Number(raw) * 1000) / 100000;
                else
                    next[fl.name] = String(raw ?? '').trim() || null;
            }
            await run('saveSetting', { p_key: settingKey, p_value: next });
        }, children: [note && _jsx("div", { className: "sm:col-span-2", children: note }), fields.map((fl) => {
                const v = value?.[fl.name];
                if (fl.type === 'checkbox') {
                    return (_jsxs("label", { className: `flex items-start gap-2.5 text-sm sm:col-span-2 ${fl.disabled ? 'opacity-55' : ''}`, children: [_jsx("input", { name: fl.name, type: "checkbox", defaultChecked: Boolean(v), disabled: fl.disabled, className: "mt-0.5 h-4 w-4 accent-[var(--brand)]" }), _jsxs("span", { children: [fl.label, fl.hint && _jsx("span", { className: "block text-xs text-muted", children: fl.hint })] })] }, fl.name));
                }
                const common = { name: fl.name, dir: fl.dir, disabled: fl.disabled, className: 'input a-input' };
                return (_jsxs("label", { className: fl.type === 'textarea' || fl.wide ? 'sm:col-span-2' : '', children: [_jsx("span", { className: "a-label", children: fl.label }), fl.type === 'textarea'
                            ? _jsx("textarea", { ...common, rows: 4, defaultValue: v == null ? '' : String(v), className: "input a-input min-h-24 py-2" })
                            : _jsx("input", { ...common, type: fl.type === 'percent' ? 'number' : fl.type ?? 'text', min: fl.min, max: fl.type === 'percent' ? 100 : fl.max, step: fl.type === 'percent' ? '0.01' : fl.step, defaultValue: v == null ? '' : fl.type === 'percent' ? String(Math.round(Number(v) * 10000) / 100) : String(v), className: `input a-input ${fl.type === 'number' || fl.type === 'percent' || fl.type === 'tel' ? 'num' : ''}` }), fl.hint && _jsx("span", { className: "mt-1 block text-xs text-muted", children: fl.hint })] }, fl.name));
            }), _jsx("div", { className: "sm:col-span-2", children: _jsxs("button", { className: "btn btn-secondary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] }) })] }));
}
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
export function HoursForm({ value, dayNames }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [days, setDays] = useState(value?.days ?? {});
    const upd = (k, patch) => setDays((s) => ({ ...s, [k]: { ...s[k], ...patch } }));
    return (_jsxs("form", { className: "space-y-3", onSubmit: async (e) => {
            e.preventDefault();
            const clean = {};
            for (const k of DAYS) {
                const x = days[k];
                if (x?.closed)
                    clean[k] = { closed: true };
                else if (x?.open && x?.close)
                    clean[k] = { open: x.open, close: x.close };
            }
            await run('saveSetting', { p_key: 'hours', p_value: { ...(value ?? {}), timezone: value?.timezone ?? 'Asia/Amman', days: clean } });
        }, children: [_jsx("p", { className: "text-sm text-muted", children: d.settings.hoursHint }), _jsx("div", { className: "divide-y divide-line rounded-[var(--radius-sm)] border border-line", children: DAYS.map((k) => {
                    const x = days[k] ?? {};
                    return (_jsxs("div", { className: "grid grid-cols-[6rem_1fr] items-center gap-3 px-4 py-2.5 sm:grid-cols-[8rem_1fr_1fr_auto]", children: [_jsx("span", { className: "text-sm font-medium", children: dayNames[k] ?? k }), _jsxs("label", { className: "flex items-center gap-2 text-xs text-muted", children: [d.settings.open, _jsx("input", { type: "time", value: x.open ?? '', disabled: x.closed, onChange: (e) => upd(k, { open: e.target.value }), className: "input a-input num !min-h-9 flex-1" })] }), _jsxs("label", { className: "flex items-center gap-2 text-xs text-muted max-sm:col-start-2", children: [d.settings.close, _jsx("input", { type: "time", value: x.close ?? '', disabled: x.closed, onChange: (e) => upd(k, { close: e.target.value }), className: "input a-input num !min-h-9 flex-1" })] }), _jsxs("label", { className: "flex items-center gap-2 text-sm max-sm:col-start-2", children: [_jsx("input", { type: "checkbox", checked: Boolean(x.closed), onChange: (e) => upd(k, { closed: e.target.checked }), className: "h-4 w-4 accent-[var(--brand)]" }), d.settings.closed] })] }, k));
                }) }), _jsxs("button", { className: "btn btn-secondary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] }));
}
export function AnnouncementsForm({ value }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [items, setItems] = useState(value ?? []);
    const upd = (id, patch) => setItems((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    return (_jsxs("form", { className: "space-y-3", onSubmit: async (e) => {
            e.preventDefault();
            await run('saveSetting', { p_key: 'announcements', p_value: items.filter((x) => x.text_en.trim() || x.text_ar.trim()).map((x) => ({ ...x, href: x.href?.trim() || null })) });
        }, children: [items.map((x) => (_jsxs("fieldset", { className: "grid gap-3 rounded-[var(--radius-sm)] border border-line p-3 sm:grid-cols-2", children: [_jsx("legend", { className: "sr-only", children: d.settings.announcement }), _jsx("input", { "aria-label": `${d.settings.announcement} (EN)`, placeholder: `${d.settings.announcement} (EN)`, dir: "ltr", value: x.text_en, onChange: (e) => upd(x.id, { text_en: e.target.value }), className: "input a-input" }), _jsx("input", { "aria-label": `${d.settings.announcement} (ع)`, placeholder: `${d.settings.announcement} (ع)`, dir: "rtl", value: x.text_ar, onChange: (e) => upd(x.id, { text_ar: e.target.value }), className: "input a-input" }), _jsx("input", { "aria-label": d.settings.link, placeholder: d.settings.link, dir: "ltr", value: x.href ?? '', onChange: (e) => upd(x.id, { href: e.target.value }), className: "input a-input" }), _jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsxs("label", { className: "flex items-center gap-2 text-sm", children: [_jsx("input", { type: "checkbox", checked: x.active, onChange: (e) => upd(x.id, { active: e.target.checked }), className: "h-4 w-4 accent-[var(--brand)]" }), d.common.active] }), _jsx("button", { type: "button", onClick: () => setItems((s) => s.filter((y) => y.id !== x.id)), className: "icon-btn h-8 w-8 text-danger", "aria-label": d.common.remove, children: _jsx(Trash2, { size: 15, "aria-hidden": true }) })] })] }, x.id))), _jsxs("div", { className: "flex gap-2", children: [_jsxs("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: () => setItems((s) => [...s, { id: `a${Date.now().toString(36)}`, text_en: '', text_ar: '', href: '', active: true }]), children: [_jsx(Plus, { size: 14, "aria-hidden": true }), d.settings.addAnnouncement] }), _jsxs("button", { className: "btn btn-secondary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] }));
}
export function PurgeButton() {
    const { d, toast } = useAdmin();
    const { run, busy } = useMutation();
    return (_jsxs("button", { type: "button", className: "btn btn-secondary btn-sm text-danger", disabled: busy, onClick: async () => {
            if (!window.confirm(`${d.settings.purge}\n${d.settings.purgeHint}\n${d.common.irreversible}`))
                return;
            const res = await run('purgeDemoData', {}, { success: false });
            const r = res?.data;
            if (r)
                toast(d.settings.purged.replace('{orders}', String(r.orders ?? 0)).replace('{products}', String(r.products ?? 0)));
        }, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.settings.purge] }));
}
