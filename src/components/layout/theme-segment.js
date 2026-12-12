'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/providers/theme';
import { useLocale } from '@/components/providers/locale';
export function ThemeSegment() {
    const { theme, toggle } = useTheme();
    const { dict } = useLocale();
    return (_jsx("div", { role: "radiogroup", "aria-label": dict.theme.label, className: "grid grid-cols-2 gap-1 rounded-full border border-line-strong bg-surface p-1", children: ['light', 'dark'].map((t) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": theme === t, onClick: () => theme !== t && toggle(), className: `flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition ${theme === t ? 'bg-ink text-bg' : 'text-ink-soft hover:bg-surface-2'}`, children: [t === 'light' ? _jsx(Sun, { size: 16, "aria-hidden": true }) : _jsx(Moon, { size: 16, "aria-hidden": true }), dict.theme[t]] }, t))) }));
}
