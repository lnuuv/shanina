'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { Check, Scale, ShoppingBag } from 'lucide-react';
import { useCart } from '@/components/cart/cart-context';
import { QuantityStepper } from '@/components/cart/quantity';
import { useLocale } from '@/components/providers/locale';
import { formatMoney, weightLabel, weightPrice } from '@/lib/format';
import { fmt } from '@/lib/i18n';
import { pick } from '@/lib/i18n/config';
import { useVariantImage } from './variant-image';
const QUICK_WEIGHTS = [250, 500, 1000];
const MIN_G = 50;
const MAX_G = 20000;
/**
 * Variant / option / quantity picker. The price shown here is a preview computed from the
 * server's catalog data; the cart and checkout re-price everything on the server.
 */
export function ProductBuy({ product }) {
    const { locale, dict, currency } = useLocale();
    const { add, setOpen } = useCart();
    const firstVariant = product.variants.find((v) => v.is_default && v.in_stock) ?? product.variants.find((v) => v.in_stock) ?? product.variants[0];
    const [variantId, setVariantId] = useState(firstVariant?.id ?? null);
    const [picked, setPicked] = useState(() => Object.fromEntries(product.option_groups.map((g) => [g.id, g.options.filter((o) => o.is_default).map((o) => o.id)])));
    const [qty, setQty] = useState(1);
    const [added, setAdded] = useState(false);
    const variantImage = useVariantImage();
    // Sold by weight: catalog price is per kilo; the customer picks a quick weight or types grams.
    const byWeight = !!product.sell_by_weight;
    const [grams, setGrams] = useState(1000);
    const [custom, setCustom] = useState('');
    // What was typed is kept as typed: "12.5" or "-5" is reported, never quietly turned into 125 or 5.
    const customText = custom.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
    const customDigits = /^\d+$/.test(customText);
    const customGrams = customText === '' ? null : customDigits ? Number(customText) : NaN;
    const weight = customGrams != null ? customGrams : grams;
    const weightOk = !byWeight || (Number.isInteger(weight) && weight >= MIN_G && weight <= MAX_G);
    const weightError = customGrams != null && !customDigits ? dict.product.weightDigits : dict.errors.invalid_weight;
    const variant = product.variants.find((v) => v.id === variantId) ?? null;
    const options = product.option_groups.flatMap((g) => g.options.filter((o) => picked[g.id]?.includes(o.id)));
    const base = (variant ? variant.price : product.price) + options.reduce((s, o) => s + o.price_delta, 0);
    const unit = byWeight ? (weightOk ? weightPrice(base, weight) : 0) : base;
    const missing = product.option_groups.filter((g) => (picked[g.id]?.length ?? 0) < g.min_select);
    const available = product.is_available && (variant ? variant.in_stock : product.stock.in_stock);
    const maxQty = useMemo(() => {
        const a = product.variants.length ? null : product.stock.available;
        return Math.max(1, Math.min(50, a ?? 50));
    }, [product]);
    const toggle = (groupId, optionId, single, max) => {
        setPicked((p) => {
            const cur = p[groupId] ?? [];
            if (single)
                return { ...p, [groupId]: cur.includes(optionId) && !product.option_groups.find((g) => g.id === groupId)?.min_select ? [] : [optionId] };
            if (cur.includes(optionId))
                return { ...p, [groupId]: cur.filter((x) => x !== optionId) };
            if (max != null && cur.length >= max)
                return p;
            return { ...p, [groupId]: [...cur, optionId] };
        });
    };
    const pickVariant = (id) => {
        setVariantId(id);
        variantImage?.setImage(product.variants.find((v) => v.id === id)?.image_path ?? null);
    };
    const onAdd = () => {
        if (!available || missing.length || !weightOk)
            return;
        const w = byWeight ? weight : null;
        const label = (l, name) => [name, w ? weightLabel(w, l) : null].filter(Boolean).join(' · ') || null;
        add({
            product_id: product.id, variant_id: variant?.id ?? null, option_ids: options.map((o) => o.id), weight_grams: w, slug: product.slug,
            name_en: product.name_en, name_ar: product.name_ar, variant_name_en: label('en', variant?.name_en), variant_name_ar: label('ar', variant?.name_ar),
            image_path: variant?.image_path || product.image_path, visual: product.visual, price: unit,
        }, qty);
        setAdded(true);
        setOpen(true);
        window.setTimeout(() => setAdded(false), 1600);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsxs("div", { children: [_jsxs("p", { className: "num flex flex-wrap items-baseline gap-3 text-3xl font-semibold", children: [_jsx("span", { className: product.compare_at_price && product.compare_at_price > unit ? 'text-danger' : undefined, children: formatMoney(unit * qty, locale, currency) }), product.compare_at_price != null && product.compare_at_price > product.price && !variant && (_jsx("s", { className: "text-lg font-normal text-muted", children: formatMoney(product.compare_at_price * qty, locale, currency) }))] }), byWeight && _jsxs("p", { className: "num mt-1 text-sm text-muted", children: [fmt(dict.product.pricePerKg, { price: formatMoney(base, locale, currency) }), weightOk ? ` · ${weightLabel(weight, locale)}` : ''] }), qty > 1 && _jsxs("p", { className: "num mt-1 text-sm text-muted", children: [formatMoney(unit, locale, currency), " \u00D7 ", qty] }), _jsx("p", { className: "mt-2 text-sm text-muted", children: dict.product.priceNote })] }), product.variants.length > 0 && (_jsxs("fieldset", { children: [_jsx("legend", { className: "label mb-3", children: dict.product.variants }), _jsx("div", { className: "flex flex-wrap gap-2.5", children: product.variants.map((v) => (_jsxs("label", { className: `relative cursor-pointer ${v.in_stock ? '' : 'cursor-not-allowed'}`, children: [_jsx("input", { type: "radio", name: "variant", className: "peer sr-only", value: v.id, checked: variantId === v.id, disabled: !v.in_stock, onChange: () => pickVariant(v.id) }), _jsxs("span", { className: "flex min-h-14 min-w-24 flex-col justify-center rounded-[var(--radius-md)] border border-line-strong px-4 py-2 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:shadow-[inset_0_0_0_1px_var(--brand)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] peer-disabled:opacity-45", children: [_jsx("span", { className: "font-semibold", children: pick(v, 'name', locale) }), _jsx("span", { className: "num text-sm text-muted", children: v.in_stock ? `${formatMoney(v.price, locale, currency)}${byWeight ? ` / ${dict.product.perKg}` : ''}` : dict.product.outOfStock })] })] }, v.id))) })] })), byWeight && (_jsxs("fieldset", { children: [_jsxs("legend", { className: "label mb-3 flex items-center gap-2", children: [_jsx(Scale, { size: 16, "aria-hidden": true }), " ", dict.product.weight] }), _jsxs("div", { role: "radiogroup", className: "flex flex-wrap gap-2.5", children: [QUICK_WEIGHTS.map((g) => {
                                const on = customGrams == null && grams === g;
                                return (_jsxs("button", { type: "button", role: "radio", "aria-checked": on, onClick: () => { setGrams(g); setCustom(''); }, className: `flex min-h-14 min-w-24 flex-col justify-center rounded-[var(--radius-md)] border px-4 py-2 text-start transition ${on ? 'border-brand bg-brand-soft shadow-[inset_0_0_0_1px_var(--brand)]' : 'border-line-strong'}`, children: [_jsx("span", { className: "num font-semibold", children: weightLabel(g, locale) }), _jsx("span", { className: "num text-sm text-muted", children: formatMoney(weightPrice(base, g), locale, currency) })] }, g));
                            }), _jsxs("label", { className: `flex min-h-14 min-w-36 flex-col justify-center rounded-[var(--radius-md)] border px-3 py-1.5 transition ${customGrams != null ? 'border-brand bg-brand-soft shadow-[inset_0_0_0_1px_var(--brand)]' : 'border-line-strong'}`, children: [_jsx("span", { className: "text-xs text-muted", children: dict.product.customWeight }), _jsxs("span", { className: "flex items-center gap-1.5", children: [_jsx("input", { type: "text", inputMode: "numeric", maxLength: 6, value: custom, placeholder: "750", dir: "ltr", onChange: (e) => setCustom(e.target.value), "aria-describedby": "w-hint", "aria-invalid": weightOk ? undefined : true, className: "num w-20 bg-transparent font-semibold outline-none", "aria-label": `${dict.product.customWeight} (${dict.product.grams})` }), _jsx("span", { className: "text-sm text-muted", children: dict.product.grams })] })] })] }), _jsx("p", { id: "w-hint", className: `mt-2 text-xs ${weightOk ? 'text-muted' : 'text-danger'}`, children: weightOk ? dict.product.weightHint : weightError })] })), product.option_groups.map((g) => {
                const single = g.max_select === 1;
                return (_jsxs("fieldset", { children: [_jsxs("legend", { className: "label mb-3 flex items-center gap-2", children: [pick(g, 'name', locale), _jsxs("span", { className: "text-xs font-normal text-muted", children: [g.min_select > 0 ? dict.product.required : dict.product.optional, !single && g.max_select ? ` · ${fmt(dict.product.upTo, { n: g.max_select })}` : ''] })] }), _jsx("div", { className: "flex flex-wrap gap-2", children: g.options.map((o) => {
                                const on = picked[g.id]?.includes(o.id) ?? false;
                                return (_jsxs("button", { type: "button", role: single ? 'radio' : 'checkbox', "aria-checked": on, className: "chip", "aria-pressed": on, onClick: () => toggle(g.id, o.id, single, g.max_select), children: [on && _jsx(Check, { size: 14, "aria-hidden": true }), pick(o, 'name', locale), o.price_delta !== 0 && _jsxs("span", { className: "num text-xs opacity-75", children: [o.price_delta > 0 ? '+' : '−', formatMoney(Math.abs(o.price_delta), locale, currency)] })] }, o.id));
                            }) })] }, g.id));
            }), _jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx(QuantityStepper, { value: qty, onChange: (n) => setQty(Math.max(1, Math.min(maxQty, n))), max: maxQty, label: dict.product.quantity }), _jsxs("button", { type: "button", onClick: onAdd, disabled: !available || missing.length > 0 || !weightOk, className: "btn btn-primary btn-lg min-w-[220px] flex-1 disabled:opacity-50", children: [added ? _jsx(Check, { size: 19, "aria-hidden": true }) : _jsx(ShoppingBag, { size: 19, "aria-hidden": true }), !available ? dict.product.outOfStock : added ? dict.actions.added : dict.actions.addToCart] })] }), _jsx("p", { className: "text-sm", "aria-live": "polite", children: !available ? _jsx("span", { className: "text-muted", children: dict.product.unavailable })
                    : !variant && product.stock.low_stock ? _jsx("span", { className: "text-warning", children: product.stock.available != null ? fmt(dict.product.leftInStock, { n: product.stock.available }) : dict.product.lowStock })
                        : _jsxs("span", { className: "inline-flex items-center gap-2 text-success", children: [_jsx("span", { className: "h-2 w-2 rounded-full bg-success" }), dict.product.inStock] }) })] }));
}
