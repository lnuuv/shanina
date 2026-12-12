'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useActionState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { updateProfile } from '@/app/actions/auth';
import { useLocale } from '@/components/providers/locale';
import { errorMessage } from '@/lib/i18n';
/** Name and mobile number used at checkout; the customer can change them any time. */
export function ProfileForm({ name, phone }) {
    const { dict } = useLocale();
    const a = dict.account;
    const [state, action, pending] = useActionState(updateProfile, null);
    return (_jsxs("form", { action: action, className: "card grid gap-5 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end md:p-6", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "p-name", className: "label mb-2 block", children: a.fullName }), _jsx("input", { id: "p-name", name: "full_name", required: true, maxLength: 100, autoComplete: "name", defaultValue: name, className: "input" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "p-phone", className: "label mb-2 block", children: a.phone }), _jsx("input", { id: "p-phone", name: "phone", type: "tel", inputMode: "tel", required: true, minLength: 9, maxLength: 40, autoComplete: "tel", dir: "ltr", placeholder: "07X XXX XXXX", defaultValue: phone, className: "input num text-start rtl:text-end" })] }), _jsxs("button", { className: "btn btn-primary !min-h-12", disabled: pending, children: [pending ? _jsx(Loader2, { size: 18, className: "animate-spin", "aria-hidden": true }) : _jsx(Check, { size: 18, "aria-hidden": true }), a.save] }), state?.error && _jsx("p", { role: "alert", className: "text-sm text-danger sm:col-span-3", children: errorMessage(dict, state.error) }), state?.ok && _jsx("p", { role: "status", className: "text-sm text-success sm:col-span-3", children: a.saved })] }));
}
