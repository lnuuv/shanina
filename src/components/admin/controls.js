'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from '@/lib/compat/navigation';
import { Loader2, RefreshCw, Search, X } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { getBrowserClient } from '@/lib/supabase/browser';
import { realtimeEnabled } from '@/lib/env';
/** Native <dialog> (focus trap, Esc, backdrop) with a trigger. Optionally controlled via open/onOpenChange. */
export function Dialog({ trigger, title, children, drawer = false, open: controlled, onOpenChange }) {
    const ref = useRef(null);
    const { d } = useAdmin();
    const [internal, setInternal] = useState(false);
    const shown = controlled ?? internal;
    const setShown = (v) => { if (controlled === undefined)
        setInternal(v); onOpenChange?.(v); };
    const open = () => setShown(true);
    const close = () => setShown(false);
    // Content mounts with `shown`; the element itself is opened/closed after commit (DOM calls only).
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        if (shown && !el.open)
            el.showModal();
        if (!shown && el.open)
            el.close();
    }, [shown]);
    const id = useId();
    return (_jsxs(_Fragment, { children: [trigger?.(open), _jsx("dialog", { ref: ref, "aria-labelledby": id, className: drawer ? 'a-drawer' : 'a-dialog', onClose: () => { if (shown)
                    close(); }, onClick: (e) => { if (e.target === e.currentTarget)
                    close(); }, children: shown && (_jsxs("div", { className: "flex max-h-[inherit] flex-col", children: [_jsxs("div", { className: "flex items-center justify-between gap-3 border-b border-line px-5 py-4", children: [_jsx("h2", { id: id, className: "text-lg font-semibold", children: title }), _jsx("button", { type: "button", onClick: close, className: "icon-btn h-9 w-9", "aria-label": d.common.close, children: _jsx(X, { size: 18, "aria-hidden": true }) })] }), _jsx("div", { className: "overflow-y-auto p-5", children: children(close) })] })) })] }));
}
/** One-click write with optional confirmation. */
export function ActionButton({ op, args, children, confirm, className = 'btn btn-secondary btn-sm', success, onDone, disabled }) {
    const { run, busy } = useMutation();
    const { d } = useAdmin();
    return (_jsxs("button", { type: "button", className: className, disabled: busy || disabled, onClick: async () => {
            if (confirm && !window.confirm(`${confirm}\n${d.common.areYouSure}`))
                return;
            const res = await run(op, args, { success });
            if (res)
                onDone?.(res.data);
        }, children: [busy && _jsx(Loader2, { size: 15, className: "animate-spin", "aria-hidden": true }), children] }));
}
/** URL-driven filters: every change replaces the query string, the server re-renders. */
export function useQueryState() {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const [pending, start] = useTransition();
    const set = (patch, keepPage = false) => {
        const next = new URLSearchParams(params.toString());
        for (const [k, v] of Object.entries(patch)) {
            if (v)
                next.set(k, v);
            else
                next.delete(k);
        }
        if (!keepPage)
            next.delete('page');
        start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ''}`, { scroll: false }));
    };
    return { params, set, pending };
}
export function SearchBox({ placeholder, param = 'q' }) {
    const { params, set, pending } = useQueryState();
    const [v, setV] = useState(params.get(param) ?? '');
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const t = window.setTimeout(() => set({ [param]: v.trim() || null }), 300);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [v]);
    return (_jsxs("label", { className: "relative block min-w-[220px] flex-1 sm:max-w-sm", children: [_jsx("span", { className: "sr-only", children: placeholder }), pending ? _jsx(Loader2, { size: 16, "aria-hidden": true, className: "absolute start-3 top-1/2 -translate-y-1/2 animate-spin text-muted" })
                : _jsx(Search, { size: 16, "aria-hidden": true, className: "absolute start-3 top-1/2 -translate-y-1/2 text-muted" }), _jsx("input", { type: "search", value: v, onChange: (e) => setV(e.target.value), placeholder: placeholder, className: "input a-input !ps-9" })] }));
}
/** URL-backed select; always starts with "<label>: All" so the empty state is explicit. */
export function SelectFilter({ param, options, label }) {
    const { params, set } = useQueryState();
    const { d } = useAdmin();
    return (_jsxs("label", { className: "block", children: [_jsx("span", { className: "sr-only", children: label }), _jsxs("select", { className: "input a-input !pe-9", value: params.get(param) ?? '', onChange: (e) => set({ [param]: e.target.value || null }), "aria-label": label, children: [_jsxs("option", { value: "", children: [label, ": ", d.all] }), options.filter((o) => o.value !== '').map((o) => _jsx("option", { value: o.value, children: o.label }, o.value))] })] }));
}
export function DateFilter({ param, label, fallback }) {
    const { params, set } = useQueryState();
    return (_jsxs("label", { className: "flex items-center gap-2 text-sm text-muted", children: [_jsx("span", { children: label }), _jsx("input", { type: "date", className: "input a-input num w-[9.5rem]", value: params.get(param) ?? fallback ?? '', onChange: (e) => set({ [param]: e.target.value || null }) })] }));
}
/** Keeps a live view fresh: refreshes server data every `ms` while the tab is visible. */
/**
 * Keeps a dashboard view current. With `realtime`, Supabase Realtime pushes row changes (RLS
 * applies: only team members receive order events) and polling drops to a slow safety net.
 * Without realtime (disabled, unavailable or not yet connected) it polls every `ms`.
 */
export function AutoRefresh({ ms = 20000, realtime }) {
    const router = useRouter();
    const { d } = useAdmin();
    const [, start] = useTransition();
    const [at, setAt] = useState(null);
    const [live, setLive] = useState(false);
    const interval = live ? Math.max(ms, 120000) : ms;
    useEffect(() => {
        const tick = () => { if (document.visibilityState === 'visible')
            start(() => { router.refresh(); setAt(new Date()); }); };
        const id = window.setInterval(tick, interval);
        document.addEventListener('visibilitychange', tick);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
    }, [interval, router]);
    useEffect(() => {
        if (!realtime || !realtimeEnabled())
            return;
        const supabase = getBrowserClient();
        let timer;
        // Bursts (an order plus its items, history and payment) collapse into one refresh.
        const changed = () => {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => start(() => { router.refresh(); setAt(new Date()); }), 400);
        };
        const channel = supabase.channel(`admin-${realtime}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: realtime }, changed)
            .subscribe((status) => setLive(status === 'SUBSCRIBED'));
        return () => { window.clearTimeout(timer); setLive(false); void supabase.removeChannel(channel); };
    }, [realtime, router]);
    return (_jsxs("span", { className: "inline-flex items-center gap-2 text-xs text-muted", title: at ? at.toLocaleTimeString() : undefined, children: [_jsxs("span", { className: "relative flex h-2 w-2", children: [_jsx("span", { className: "absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" }), _jsx("span", { className: "relative inline-flex h-2 w-2 rounded-full bg-success" })] }), _jsx("span", { "aria-live": "polite", children: live ? d.common.live : d.common.updatedLive }), _jsx("button", { type: "button", onClick: () => start(() => { router.refresh(); setAt(new Date()); }), className: "icon-btn h-7 w-7", "aria-label": d.common.refresh, children: _jsx(RefreshCw, { size: 13, "aria-hidden": true }) })] }));
}
export function PrintButton() {
    const { d } = useAdmin();
    return _jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => window.print(), children: d.common.print });
}
