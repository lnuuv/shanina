'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import Link from '@/lib/compat/link';
import { Check, Plus } from 'lucide-react';
import { useCart } from '@/components/cart/cart-context';
import { useLocale } from '@/components/providers/locale';
import { href } from '@/lib/i18n/config';
/** Quick add for simple products; products with sizes/options open the product page instead. */
export function QuickAdd({ product, className = '' }) {
    const { add, setOpen } = useCart();
    const { locale, dict } = useLocale();
    const [done, setDone] = useState(false);
    const inStock = product.is_available && product.stock.in_stock;
    if (!inStock) {
        return _jsx("span", { className: `btn btn-sm btn-secondary pointer-events-none border-dashed text-muted ${className}`, children: dict.actions.soldOut });
    }
    if (product.sell_by_weight) {
        return _jsx(Link, { href: href(locale, `/product/${product.slug}`), className: `btn btn-sm btn-secondary ${className}`, children: dict.product.chooseWeight });
    }
    if (product.has_options || (product.has_variants && !product.default_variant_id)) {
        return _jsx(Link, { href: href(locale, `/product/${product.slug}`), className: `btn btn-sm btn-secondary ${className}`, children: dict.actions.choose });
    }
    return (_jsxs("button", { type: "button", className: `btn btn-sm btn-primary ${className}`, onClick: () => {
            add({
                product_id: product.id, variant_id: product.default_variant_id, option_ids: [], slug: product.slug,
                name_en: product.name_en, name_ar: product.name_ar, image_path: product.image_path, visual: product.visual, price: product.price,
            });
            setDone(true);
            setOpen(true);
            window.setTimeout(() => setDone(false), 1400);
        }, "aria-label": `${dict.actions.addToCart}: ${locale === 'ar' ? product.name_ar : product.name_en}`, children: [done ? _jsx(Check, { size: 16, "aria-hidden": true }) : _jsx(Plus, { size: 16, "aria-hidden": true }), done ? dict.actions.added : dict.actions.addToCart] }));
}
