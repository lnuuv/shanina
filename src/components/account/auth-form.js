'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useActionState } from 'react';
import Link from '@/lib/compat/link';
import { Loader2 } from 'lucide-react';
import { signIn, signUp } from '@/app/actions/auth';
import { useLocale } from '@/components/providers/locale';
import { errorMessage } from '@/lib/i18n';
import { href } from '@/lib/i18n/config';
export function AuthForm({ mode, next }) {
    const { locale, dict } = useLocale();
    const [state, action, pending] = useActionState(mode === 'login' ? signIn : signUp, null);
    const a = dict.account;
    const error = !state?.error ? null
        : state.error === 'invalid' ? a.invalid
            : state.error === 'password' ? a.passwordHint
                : state.error === 'signup_failed' ? a.signupFailed
                    : errorMessage(dict, state.error);
    const q = next ? `?next=${encodeURIComponent(next)}` : '';
    return (_jsxs("form", { action: action, className: "space-y-5", children: [_jsx("input", { type: "hidden", name: "locale", value: locale }), next && _jsx("input", { type: "hidden", name: "next", value: next }), mode === 'register' && (_jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "a-name", className: "label mb-2 block", children: a.fullName }), _jsx("input", { id: "a-name", name: "full_name", required: true, maxLength: 100, autoComplete: "name", defaultValue: state?.full_name, className: "input" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "a-phone", className: "label mb-2 block", children: a.phone }), _jsx("input", { id: "a-phone", name: "phone", type: "tel", inputMode: "tel", required: true, minLength: 9, maxLength: 40, autoComplete: "tel", dir: "ltr", placeholder: "07X XXX XXXX", defaultValue: state?.phone, className: "input num text-start rtl:text-end" })] })] })), _jsxs("div", { children: [_jsx("label", { htmlFor: "a-email", className: "label mb-2 block", children: a.email }), _jsx("input", { id: "a-email", name: "email", type: "email", required: true, maxLength: 254, autoComplete: "email", dir: "ltr", defaultValue: state?.email, className: "input text-start rtl:text-end" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "a-pass", className: "label mb-2 block", children: a.password }), _jsx("input", { id: "a-pass", name: "password", type: "password", required: true, minLength: 8, maxLength: 72, autoComplete: mode === 'login' ? 'current-password' : 'new-password', dir: "ltr", className: "input text-start rtl:text-end", "aria-describedby": mode === 'register' ? 'a-pass-h' : undefined }), mode === 'register' && _jsx("p", { id: "a-pass-h", className: "hint mt-1.5", children: a.passwordHint })] }), error && _jsx("p", { role: "alert", className: "rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger", children: error }), state?.info === 'check_email' && _jsx("p", { role: "status", className: "rounded-[var(--radius-md)] bg-success-soft p-3 text-sm text-success", children: a.checkEmail }), _jsxs("button", { className: "btn btn-primary btn-lg w-full", disabled: pending, children: [pending && _jsx(Loader2, { size: 18, className: "animate-spin", "aria-hidden": true }), mode === 'login' ? a.signIn : a.signUp] }), _jsxs("p", { className: "text-center text-sm text-muted", children: [mode === 'login' ? a.noAccount : a.haveAccount, ' ', _jsx(Link, { className: "font-semibold text-ink underline underline-offset-4", href: href(locale, `${mode === 'login' ? '/register' : '/login'}${q}`), children: mode === 'login' ? a.signUp : a.signIn })] })] }));
}
