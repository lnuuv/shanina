'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useRouter } from '@/lib/compat/navigation';
import { Search, X } from 'lucide-react';
import { useLocale } from '@/components/providers/locale';
import { TrackForm } from './track-form';
/** "Track another order": a small button that opens the reference + phone form. */
export function OtherOrder({ initialRef, defaultOpen, canHide }) {
    const { dict } = useLocale();
    const [open, setOpen] = useState(defaultOpen);
    if (!open) {
        return (_jsxs("button", { type: "button", onClick: () => setOpen(true), className: "btn btn-secondary btn-sm", "aria-expanded": "false", children: [_jsx(Search, { size: 15, "aria-hidden": true }), " ", dict.track.other] }));
    }
    if (!canHide)
        return _jsx(TrackForm, { initialRef: initialRef });
    return (_jsxs("section", { "aria-labelledby": "other-h", className: "space-y-5", children: [_jsxs("div", { className: "flex items-center justify-between gap-4", children: [_jsx("h2", { id: "other-h", className: "font-display text-2xl", children: dict.track.other }), _jsxs("button", { type: "button", onClick: () => setOpen(false), className: "btn btn-ghost btn-sm", "aria-expanded": "true", children: [_jsx(X, { size: 15, "aria-hidden": true }), " ", dict.track.hideOther] })] }), _jsx(TrackForm, { initialRef: initialRef })] }));
}
/** Keeps open orders fresh while the page is visible (status changes appear without reloading). */
export function AutoRefresh({ seconds = 30 }) {
    const router = useRouter();
    useEffect(() => {
        const tick = () => { if (document.visibilityState === 'visible')
            router.refresh(); };
        const id = window.setInterval(tick, seconds * 1000);
        document.addEventListener('visibilitychange', tick);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
    }, [router, seconds]);
    return null;
}
