'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
const AdminContext = createContext(null);
export function AdminProvider({ value, children }) {
    const [toasts, setToasts] = useState([]);
    const seq = useRef(0);
    const toast = useCallback((text, tone = 'ok') => {
        const id = ++seq.current;
        setToasts((t) => [...t.slice(-2), { id, text, tone }]);
        window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3200);
    }, []);
    const ctx = useMemo(() => ({ ...value, toast }), [value, toast]);
    return (_jsxs(AdminContext.Provider, { value: ctx, children: [children, _jsx("div", { className: "pointer-events-none fixed inset-x-0 bottom-4 z-[var(--z-toast)] flex flex-col items-center gap-2 px-4", "aria-live": "polite", children: toasts.map((t) => (_jsxs("div", { role: t.tone === 'error' ? 'alert' : 'status', className: `pointer-events-auto flex max-w-md items-center gap-3 rounded-[var(--radius-md)] px-4 py-3 text-sm shadow-lg animate-[rise_0.3s_var(--ease-out-soft)] ${t.tone === 'error' ? 'bg-danger text-on-danger' : 'bg-ink text-bg'}`, children: [t.tone === 'error' ? _jsx(AlertCircle, { size: 17, "aria-hidden": true }) : _jsx(CheckCircle2, { size: 17, "aria-hidden": true }), _jsx("span", { className: "flex-1", children: t.text }), _jsx("button", { type: "button", onClick: () => setToasts((x) => x.filter((y) => y.id !== t.id)), "aria-label": value.d.common.close, className: "opacity-70 hover:opacity-100", children: _jsx(X, { size: 15, "aria-hidden": true }) })] }, t.id))) })] }));
}
export function useAdmin() {
    const v = useContext(AdminContext);
    if (!v)
        throw new Error('useAdmin outside AdminProvider');
    return v;
}
