'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useActionState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { trackOrder } from '@/app/actions/store';
import { useLocale } from '@/components/providers/locale';
import { errorMessage } from '@/lib/i18n';
import { OrderView } from './order-view';
export function TrackForm({ initialRef }) {
    const { locale, dict } = useLocale();
    const [state, action, pending] = useActionState(trackOrder, null);
    const error = state?.error === 'not_found' ? dict.track.notFound : state?.error === 'rate_limited' ? dict.track.limited : state?.error ? errorMessage(dict, state.error) : null;
    return (_jsxs("div", { className: "space-y-12", children: [_jsxs("form", { action: action, className: "card grid max-w-3xl gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end md:p-6", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "t-ref", className: "label mb-2 block", children: dict.track.reference }), _jsx("input", { id: "t-ref", name: "reference", required: true, maxLength: 40, defaultValue: state?.reference ?? initialRef, placeholder: dict.track.referencePlaceholder, dir: "ltr", autoCapitalize: "characters", autoComplete: "off", className: "input num text-start uppercase rtl:text-end" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "t-phone", className: "label mb-2 block", children: dict.track.phone }), _jsx("input", { id: "t-phone", name: "phone", type: "tel", inputMode: "tel", required: true, maxLength: 40, defaultValue: state?.phone ?? '', autoComplete: "tel", dir: "ltr", placeholder: "07X XXX XXXX", className: "input num text-start rtl:text-end" })] }), _jsxs("button", { className: "btn btn-primary !min-h-12", disabled: pending, children: [pending ? _jsx(Loader2, { size: 18, className: "animate-spin", "aria-hidden": true }) : _jsx(Search, { size: 18, "aria-hidden": true }), dict.track.submit] }), error && _jsx("p", { role: "alert", className: "text-danger sm:col-span-3", children: error })] }), state?.order && (_jsxs("div", { "aria-live": "polite", children: [_jsxs("p", { className: "mb-6 text-sm text-muted", children: [dict.confirmation.reference, " ", _jsx("span", { className: "num ltr font-semibold text-ink", children: state.order.reference })] }), _jsx(OrderView, { order: state.order, locale: locale, dict: dict })] }))] }));
}
