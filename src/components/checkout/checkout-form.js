'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { startTransition, useActionState, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from '@/lib/compat/link';
import { AlertCircle, ArrowLeft, Banknote, Loader2, Lock, ShoppingBag, Tag, X } from 'lucide-react';
import { placeOrder, quoteCart } from '@/app/actions/store';
import { linePayload, useCart } from '@/components/cart/cart-context';
import { useLocale } from '@/components/providers/locale';
import { ProductMedia } from '@/components/product/product-media';
import { errorMessage, fmt, plural } from '@/lib/i18n';
import { formatMoney } from '@/lib/format';
import { href, pick } from '@/lib/i18n/config';
import { loadCheckoutDraft, saveCheckoutDraft } from './draft';
function newRequestId() {
    const c = globalThis.crypto;
    if (typeof c.randomUUID === 'function')
        return c.randomUUID();
    // randomUUID is unavailable outside secure contexts (plain-http previews)
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function CheckoutForm({ orderTypes, zones, methods, orders, userEmail, profile }) {
    const { locale, dict, currency } = useLocale();
    const { items, ready } = useCart();
    const [state, action, pending] = useActionState(placeOrder, null);
    // One id per checkout attempt: a double click or a retried request cannot create two orders.
    const [requestId] = useState(newRequestId);
    // Every field is controlled and mirrored to sessionStorage: a server error or a trip back to the
    // shop never empties the form. (The form renders only after hydration, so reading storage here is safe.)
    const [draft, setDraft] = useState(() => {
        const saved = typeof window === 'undefined' ? {} : loadCheckoutDraft();
        return {
            name: saved.name || profile?.name || '', phone: saved.phone || profile?.phone || '', email: saved.email || userEmail || '',
            orderType: orderTypes.some((t) => t.key === saved.orderType) ? saved.orderType : orderTypes[0]?.key ?? '',
            zoneId: zones.some((z) => z.id === saved.zoneId) ? saved.zoneId : '',
            area: saved.area ?? '', line1: saved.line1 ?? '', directions: saved.directions ?? '', notes: saved.notes ?? '',
            payment: methods.includes(saved.payment) ? saved.payment : methods[0] ?? '', code: saved.code ?? '',
        };
    });
    useEffect(() => { saveCheckoutDraft(draft); }, [draft]);
    const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
    const bind = (k) => ({
        value: draft[k], onChange: (e) => set(k, e.target.value),
    });
    const { orderType, zoneId, code, phone } = draft;
    const [codeInput, setCodeInput] = useState(draft.code);
    const [result, setResult] = useState(null);
    const errorRef = useRef(null);
    const type = orderTypes.find((t) => t.key === orderType);
    const needsAddress = !!type?.needs_address;
    const zoneRequired = needsAddress && zones.length > 0;
    const payload = useMemo(() => items.map(linePayload), [items]);
    // Authoritative totals from the server for the exact checkout inputs. The phone only matters
    // for per-customer discount limits, so it joins the request once a code is applied; a failed
    // placement (`state`) also re-quotes, since stock or prices may have moved.
    const quotePhone = code && phone.length >= 6 ? phone : '';
    const request = useMemo(() => ({ items: payload, orderType, zoneId, code, phone: quotePhone, after: state }), [payload, orderType, zoneId, code, quotePhone, state]);
    useEffect(() => {
        if (!ready || request.items.length === 0)
            return;
        let live = true;
        const t = window.setTimeout(async () => {
            const res = await quoteCart({
                items: request.items, order_type: request.orderType || undefined, zone_id: request.zoneId || null,
                discount_code: request.code || undefined, phone: request.phone || undefined,
            }).catch(() => ({ ok: false, error: 'generic' }));
            if (live)
                setResult(res.ok ? { for: request, quote: res.quote, error: null } : { for: request, quote: null, error: res.error });
        }, 200);
        return () => { live = false; window.clearTimeout(t); };
    }, [ready, request]);
    const quote = result?.quote ?? null;
    const quoteError = result?.error ?? null;
    const quoting = ready && payload.length > 0 && result?.for !== request;
    useEffect(() => { if (state?.error)
        errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [state]);
    if (!ready)
        return _jsx("div", { className: "skeleton h-96 rounded-[var(--radius-xl)]", "aria-busy": "true" });
    if (items.length === 0) {
        return (_jsxs("div", { className: "mx-auto flex max-w-md flex-col items-center py-16 text-center", children: [_jsx("span", { className: "grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted", children: _jsx(ShoppingBag, { size: 26, "aria-hidden": true }) }), _jsx("h2", { className: "mt-5 font-display text-2xl", children: dict.cart.empty }), _jsx(Link, { href: href(locale, '/shop'), className: "btn btn-primary mt-6", children: dict.actions.shopNow })] }));
    }
    const lineErrors = quote?.lines.some((l) => !l.ok);
    const paused = quote ? !quote.accepting : orders?.accepting === false;
    const pausedMsg = (locale === 'ar' ? orders?.paused_message_ar : orders?.paused_message_en) || dict.checkout.paused;
    const canPlace = !!quote && quote.can_checkout && !lineErrors && !paused && methods.length > 0 && !quoting && !pending
        && (!zoneRequired || !!zoneId) && !!orderType;
    const fee = quote?.fee ?? 0;
    const err = state?.error;
    const minOrder = quote?.fulfilment.min_order ?? 0;
    const belowMin = !!quote?.below_min_order && minOrder > 0;
    // Why the confirm button is off, said next to it rather than left for the customer to guess.
    const why = paused || methods.length === 0 || !orderType ? null
        : quoting || !quote ? dict.checkout.whyChecking
            : lineErrors ? dict.checkout.whyLines
                : zoneRequired && !zoneId ? dict.checkout.whyZone
                    : belowMin ? dict.checkout.whyMin
                        : null;
    // Submitting through a transition, not the form's action prop, keeps React from resetting the
    // form when the server answers with an error.
    function onSubmit(e) {
        e.preventDefault();
        if (!canPlace)
            return;
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
    }
    return (_jsxs("form", { onSubmit: onSubmit, className: "grid gap-10 lg:grid-cols-[1fr_420px] lg:gap-14", children: [_jsx("input", { type: "hidden", name: "locale", value: locale }), _jsx("input", { type: "hidden", name: "client_request_id", value: requestId }), _jsx("input", { type: "hidden", name: "items", value: JSON.stringify(payload) }), _jsx("input", { type: "hidden", name: "discount_code", value: code }), _jsxs("div", { className: "space-y-12", children: [(err || paused) && (_jsxs("div", { ref: errorRef, role: "alert", className: "flex items-start gap-3 rounded-[var(--radius-lg)] bg-danger-soft p-4 text-danger", children: [_jsx(AlertCircle, { size: 20, className: "mt-0.5 shrink-0", "aria-hidden": true }), _jsx("p", { children: paused ? pausedMsg : errorMessage(dict, err) })] })), _jsxs(Section, { n: 1, title: dict.checkout.contact, children: [_jsxs("p", { className: "mb-5 text-sm text-muted", children: [userEmail ? fmt(dict.checkout.signedInAs, { email: userEmail }) : dict.checkout.guest, profile?.name || profile?.phone ? ` · ${dict.checkout.profileHint}` : ''] }), _jsxs("div", { className: "grid gap-5 sm:grid-cols-2", children: [_jsx(Field, { label: dict.checkout.name, error: state?.field === 'name' ? errorMessage(dict, err) : undefined, children: (p) => _jsx("input", { ...p, name: "name", required: true, maxLength: 100, autoComplete: "name", ...bind('name'), className: "input" }) }), _jsx(Field, { label: dict.checkout.phone, hint: dict.checkout.phoneHint, error: state?.field === 'phone' || err === 'invalid_phone' ? errorMessage(dict, 'invalid_phone') : undefined, children: (p) => _jsx("input", { ...p, name: "phone", type: "tel", inputMode: "tel", required: true, minLength: 6, maxLength: 40, autoComplete: "tel", dir: "ltr", placeholder: "07X XXX XXXX", className: "input num text-start rtl:text-end", ...bind('phone') }) }), _jsx(Field, { label: dict.checkout.email, className: "sm:col-span-2", error: state?.field === 'email' ? errorMessage(dict, 'invalid_email') : undefined, children: (p) => _jsx("input", { ...p, name: "email", type: "email", maxLength: 254, autoComplete: "email", dir: "ltr", ...bind('email'), className: "input text-start rtl:text-end" }) })] })] }), _jsxs(Section, { n: 2, title: dict.checkout.fulfilment, children: [orderTypes.length > 1 ? (_jsxs("fieldset", { className: "mb-6", children: [_jsx("legend", { className: "label mb-3", children: dict.checkout.orderType }), _jsx("div", { className: "grid gap-3 sm:grid-cols-2", children: orderTypes.map((t) => (_jsxs("label", { className: "cursor-pointer", children: [_jsx("input", { type: "radio", name: "order_type", value: t.key, checked: orderType === t.key, onChange: () => set('orderType', t.key), className: "peer sr-only" }), _jsx("span", { className: "flex h-full items-center justify-between rounded-[var(--radius-md)] border border-line-strong p-4 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--focus)]", children: _jsx("span", { className: "font-semibold", children: pick(t, 'name', locale) }) })] }, t.key))) })] })) : _jsx("input", { type: "hidden", name: "order_type", value: orderType }), orderTypes.length === 0 && _jsx("p", { className: "text-danger", children: dict.errors.order_type_unavailable }), needsAddress && (_jsxs("div", { className: "grid gap-5 sm:grid-cols-2", children: [zones.length > 0 ? (_jsx(Field, { label: dict.checkout.zone, className: "sm:col-span-2", error: err === 'zone_required' || err === 'invalid_zone' || err === 'below_min_order' ? errorMessage(dict, err) : undefined, children: (p) => (_jsxs("select", { ...p, name: "zone_id", required: true, value: zoneId, onChange: (e) => set('zoneId', e.target.value), className: "input", children: [_jsx("option", { value: "", disabled: true, children: dict.checkout.zonePlaceholder }), zones.map((z) => (_jsxs("option", { value: z.id, children: [pick(z, 'name', locale), " \u2014 ", z.fee > 0 ? formatMoney(z.fee, locale, currency) : dict.checkout.free, z.min_order > 0 ? ` · ${fmt(dict.checkout.minShort, { amount: formatMoney(z.min_order, locale, currency) })}` : ''] }, z.id)))] })) })) : _jsx("p", { className: "text-sm text-muted sm:col-span-2", children: dict.checkout.noZones }), _jsx(Field, { label: dict.checkout.area, children: (p) => _jsx("input", { ...p, name: "area", maxLength: 120, autoComplete: "address-level3", ...bind('area'), className: "input" }) }), _jsx(Field, { label: dict.checkout.address, error: err === 'address_required' ? errorMessage(dict, err) : undefined, children: (p) => _jsx("input", { ...p, name: "line1", required: true, maxLength: 300, autoComplete: "street-address", ...bind('line1'), className: "input" }) }), _jsx(Field, { label: dict.checkout.directions, hint: dict.checkout.directionsHint, className: "sm:col-span-2", children: (p) => _jsx("input", { ...p, name: "directions", maxLength: 300, ...bind('directions'), className: "input" }) })] })), _jsx(Field, { label: dict.checkout.notes, className: "mt-5", children: (p) => _jsx("textarea", { ...p, name: "notes", maxLength: 500, rows: 3, ...bind('notes'), className: "input min-h-24 py-3" }) })] }), _jsx(Section, { n: 3, title: dict.checkout.payment, children: methods.length === 0 ? _jsx("p", { className: "text-danger", children: dict.errors.payment_method_unavailable }) : (_jsxs("fieldset", { className: "grid gap-3", children: [_jsx("legend", { className: "sr-only", children: dict.checkout.payment }), methods.map((m) => (_jsxs("label", { className: "cursor-pointer", children: [_jsx("input", { type: "radio", name: "payment_method", value: m, checked: draft.payment === m, onChange: () => set('payment', m), className: "peer sr-only" }), _jsxs("span", { className: "flex items-center gap-4 rounded-[var(--radius-md)] border border-line-strong p-4 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--focus)]", children: [_jsx("span", { className: "grid h-11 w-11 place-items-center rounded-full bg-surface text-brand", children: _jsx(Banknote, { size: 20, "aria-hidden": true }) }), _jsxs("span", { children: [_jsx("span", { className: "block font-semibold", children: dict.checkout.cash }), _jsx("span", { className: "text-sm text-muted", children: dict.checkout.cashHint })] })] })] }, m)))] })) })] }), _jsxs("aside", { className: "lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start", children: [_jsxs("div", { className: "card space-y-5 p-6", children: [_jsx("h2", { className: "font-display text-xl", children: dict.checkout.summary }), _jsx("ul", { className: "max-h-[300px] space-y-3 overflow-y-auto pe-1", children: items.map((item, idx) => {
                                    const line = quote?.lines.find((l) => l.index === idx);
                                    const name = pick(item, 'name', locale);
                                    return (_jsxs("li", { className: "flex items-center gap-3", children: [_jsxs("span", { className: "relative h-14 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2", children: [_jsx(ProductMedia, { image: item.image_path, visual: item.visual, alt: "", sizes: "48px", variant: "thumb" }), _jsx("span", { className: "num absolute -end-0 -top-0 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[0.7rem] text-bg", children: item.quantity })] }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block truncate text-sm font-medium", children: name }), !!(item.variant_name_en || line?.options?.length) && _jsx("span", { className: "block truncate text-xs text-muted", children: [pick(item, 'variant_name', locale), ...(line?.options ?? []).map((o) => pick(o, 'name', locale))].filter(Boolean).join(' · ') }), line && !line.ok && _jsx("span", { className: "block text-xs text-danger", children: line.error === 'out_of_stock' && line.available != null ? fmt(dict.cart.available, { n: line.available }) : errorMessage(dict, line.error) })] }), _jsx("span", { className: "num text-sm font-semibold", children: line?.ok ? formatMoney(line.line_total, locale, currency) : '—' })] }, item.key));
                                }) }), lineErrors && (_jsxs("p", { className: "rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger", role: "alert", children: [dict.cart.changed, " ", _jsx(Link, { href: href(locale, '/cart'), className: "font-semibold underline", children: dict.checkout.backToCart })] })), _jsxs("div", { className: "flex gap-2 border-t border-line pt-5", children: [_jsxs("label", { className: "relative flex-1", children: [_jsx("span", { className: "sr-only", children: dict.checkout.discountCode }), _jsx(Tag, { size: 16, "aria-hidden": true, className: "pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" }), _jsx("input", { value: codeInput, onChange: (e) => setCodeInput(e.target.value.toUpperCase()), placeholder: dict.checkout.discountCode, className: "input num !min-h-11 !ps-10 uppercase", maxLength: 40, autoComplete: "off", onKeyDown: (e) => { if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    set('code', codeInput.trim());
                                                } } })] }), code ? (_jsx("button", { type: "button", className: "btn btn-secondary btn-sm !min-h-11", onClick: () => { set('code', ''); setCodeInput(''); }, "aria-label": dict.actions.clear, children: _jsx(X, { size: 16, "aria-hidden": true }) })) : (_jsx("button", { type: "button", className: "btn btn-secondary btn-sm !min-h-11", onClick: () => set('code', codeInput.trim()), disabled: !codeInput.trim(), children: dict.actions.apply }))] }), code && quote?.discount.error && _jsx("p", { className: "-mt-2 text-sm text-danger", role: "alert", children: errorMessage(dict, quote.discount.error) }), _jsxs("dl", { className: "space-y-2.5 border-t border-line pt-5 text-[0.95rem]", children: [_jsx(Row, { label: dict.cart.subtotal, value: quote ? formatMoney(quote.subtotal, locale, currency) : '…' }), quote && quote.discount.amount > 0 && _jsx(Row, { label: `${dict.cart.discount} (${quote.discount.code})`, value: `− ${formatMoney(quote.discount.amount, locale, currency)}`, tone: "text-success" }), needsAddress && (_jsx(Row, { label: dict.checkout.fee, value: !quote ? '…' : zoneRequired && !zoneId ? dict.checkout.zonePlaceholder : fee > 0 ? formatMoney(fee, locale, currency) : dict.checkout.free, muted: zoneRequired && !zoneId })), quote && quote.tax.rate > 0 && quote.tax.amount > 0 && (_jsx(Row, { label: quote.tax.inclusive ? dict.checkout.taxIncluded : dict.checkout.tax, value: formatMoney(quote.tax.amount, locale, currency), muted: true })), _jsxs("div", { className: "flex items-baseline justify-between border-t border-line pt-4", children: [_jsx("dt", { className: "font-semibold", children: dict.cart.total }), _jsx("dd", { className: "num text-2xl font-semibold", children: quote ? formatMoney(quote.total, locale, currency) : '…' })] })] }), belowMin && quote ? (_jsxs("div", { role: "status", className: "rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft p-4", children: [_jsx("p", { className: "font-semibold text-ink", children: fmt(dict.cart.minLeft, {
                                            amount: formatMoney(Math.max(0, minOrder - quote.subtotal), locale, currency), min: formatMoney(minOrder, locale, currency),
                                        }) }), _jsx(Link, { href: href(locale, '/shop'), className: "btn btn-secondary btn-sm mt-3", children: dict.cart.keepShopping })] })) : quote?.fulfilment.free_delivery_over && fee > 0 ? (_jsx("p", { className: "text-sm text-muted", children: fmt(dict.cart.freeOver, { amount: formatMoney(quote.fulfilment.free_delivery_over, locale, currency) }) })) : null, quote?.fulfilment.estimated_minutes ? _jsx("p", { className: "text-sm text-muted", children: plural(locale, dict.checkout.minutes, quote.fulfilment.estimated_minutes) }) : null, quoteError && _jsx("p", { className: "text-sm text-danger", role: "alert", children: errorMessage(dict, quoteError) }), _jsxs("button", { type: "submit", disabled: !canPlace, className: "btn btn-primary btn-lg w-full disabled:opacity-50", children: [pending ? _jsx(Loader2, { size: 19, className: "animate-spin", "aria-hidden": true }) : _jsx(Lock, { size: 17, "aria-hidden": true }), pending ? dict.checkout.placing : dict.checkout.place] }), why && !pending && _jsx("p", { className: "text-center text-sm font-medium text-warning", "aria-live": "polite", children: why }), _jsx("p", { className: "text-center text-xs text-muted", children: dict.checkout.terms })] }), _jsxs(Link, { href: href(locale, '/cart'), className: "btn btn-ghost mt-3 w-full", children: [_jsx(ArrowLeft, { size: 16, "aria-hidden": true, className: "rtl:rotate-180" }), " ", dict.checkout.backToCart] })] })] }));
}
function Section({ n, title, children }) {
    return (_jsxs("section", { "aria-labelledby": `step-${n}`, children: [_jsxs("h2", { id: `step-${n}`, className: "mb-6 flex items-center gap-3 font-display text-2xl", children: [_jsx("span", { className: "num grid h-8 w-8 place-items-center rounded-full bg-ink text-sm text-bg", children: n }), title] }), children] }));
}
function Field({ label, hint, error, className = '', children }) {
    const id = useId();
    const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ') || undefined;
    return (_jsxs("div", { className: className, children: [_jsx("label", { htmlFor: id, className: "label mb-2 block", children: label }), children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy }), hint && !error && _jsx("p", { id: `${id}-h`, className: "hint mt-1.5", children: hint }), error && _jsx("p", { id: `${id}-e`, className: "mt-1.5 text-sm text-danger", children: error })] }));
}
function Row({ label, value, tone, muted }) {
    return (_jsxs("div", { className: "flex items-baseline justify-between gap-4", children: [_jsx("dt", { className: "text-ink-soft", children: label }), _jsx("dd", { className: `num ${tone ?? ''} ${muted ? 'text-sm text-muted' : ''}`, children: value })] }));
}
