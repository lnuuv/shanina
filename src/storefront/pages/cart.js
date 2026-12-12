import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { CartView } from '@/components/cart/cart-view';
export default function CartPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    return (_jsxs("div", { className: "container-x pb-16 pt-10 md:pt-16", children: [_jsx("h1", { className: "mb-8 font-display text-[length:var(--text-display-md)]", children: dict.cart.title }), _jsx(CartView, {})] }));
}
