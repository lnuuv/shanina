import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { CategoryShowcase } from '@/components/home/sections';
import { EmptyState, OfflineNotice } from '@/components/ui/states';
export default function CategoriesPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    const categories = loadedCategories;
    return (_jsxs("div", { className: "container-x pb-20 pt-10 md:pt-16", children: [_jsxs("header", { className: "mb-12 max-w-2xl", children: [_jsx("p", { className: "eyebrow mb-3", children: dict.nav.categories }), _jsx("h1", { className: "font-display text-[length:var(--text-display-lg)] leading-[1.02]", children: dict.shop.categoriesTitle }), _jsx("p", { className: "mt-4 text-lg text-ink-soft", children: dict.shop.categoriesLede })] }), !categories ? _jsx(OfflineNotice, { dict: dict }) : categories.length === 0 ? _jsx(EmptyState, { title: dict.shop.emptyCatalog })
                : _jsx(CategoryShowcase, { categories: categories, locale: locale, dict: dict })] }));
}
