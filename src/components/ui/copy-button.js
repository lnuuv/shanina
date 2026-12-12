'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useLocale } from '@/components/providers/locale';
export function CopyButton({ value }) {
    const { dict } = useLocale();
    const [done, setDone] = useState(false);
    return (_jsxs("button", { type: "button", className: "btn btn-secondary", onClick: async () => {
            try {
                await navigator.clipboard.writeText(value);
                setDone(true);
                window.setTimeout(() => setDone(false), 1500);
            }
            catch { /* clipboard blocked */ }
        }, children: [done ? _jsx(Check, { size: 16, "aria-hidden": true }) : _jsx(Copy, { size: 16, "aria-hidden": true }), _jsx("span", { "aria-live": "polite", children: done ? dict.actions.copied : dict.actions.copy })] }));
}
