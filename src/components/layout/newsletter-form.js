'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useActionState, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { subscribeNewsletter } from '@/app/actions/store';
import { useLocale } from '@/components/providers/locale';
import { errorMessage } from '@/lib/i18n';
export function NewsletterForm({ tone = 'default' }) {
    const { locale, dict } = useLocale();
    const [state, action, pending] = useActionState(subscribeNewsletter, null);
    // Checked here, not by the browser, so the message is in the page's language.
    const [invalid, setInvalid] = useState(false);
    const Arrow = locale === 'ar' ? ArrowLeft : ArrowRight;
    const error = invalid ? 'invalid_email' : state?.error;
    if (state?.ok) {
        return _jsxs("p", { className: "flex items-center gap-2 text-sm font-medium", role: "status", children: [_jsx(Check, { size: 18, "aria-hidden": true }), " ", dict.home.newsletterOk] });
    }
    return (_jsxs("form", { action: action, noValidate: true, className: "w-full max-w-md", onSubmit: (e) => {
            const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
            const bad = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
            setInvalid(bad);
            if (bad)
                e.preventDefault();
        }, children: [_jsx("input", { type: "hidden", name: "locale", value: locale }), _jsx("label", { htmlFor: `nl-${tone}`, className: "sr-only", children: dict.home.newsletterPlaceholder }), _jsxs("div", { className: `flex items-center gap-2 rounded-full border p-1.5 ps-5 ${tone === 'inverse' ? 'border-white/20 bg-white/5' : 'border-line-strong bg-surface'}`, children: [_jsx("input", { id: `nl-${tone}`, name: "email", type: "email", required: true, autoComplete: "email", inputMode: "email", dir: "ltr", placeholder: dict.home.newsletterPlaceholder, className: "min-w-0 flex-1 bg-transparent py-2 text-[0.95rem] outline-none placeholder:opacity-60 rtl:text-right", onInput: () => invalid && setInvalid(false), "aria-invalid": error ? true : undefined, "aria-describedby": error ? `nl-err-${tone}` : undefined }), _jsxs("button", { type: "submit", disabled: pending, className: "btn btn-accent btn-sm shrink-0 !min-h-11", "aria-label": dict.actions.subscribe, children: [_jsx("span", { className: "max-sm:sr-only", children: dict.actions.subscribe }), _jsx(Arrow, { size: 16, "aria-hidden": true })] })] }), error && _jsx("p", { id: `nl-err-${tone}`, className: "mt-2 text-sm text-danger", role: "alert", children: error === 'invalid_email' ? dict.home.newsletterInvalid : errorMessage(dict, error) })] }));
}
