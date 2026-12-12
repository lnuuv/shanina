import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { ChevronRight, Info, LayoutGrid, MessageCircle, PackageSearch, User } from 'lucide-react';
import { href, isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { LocaleSwitch } from '@/components/layout/locale-switch';
import { ThemeSegment } from '@/components/layout/theme-segment';
/** Mobile "More" tab: secondary pages and preferences. */
export default function MorePage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    const links = [
        { href: '/categories', label: dict.nav.categories, icon: LayoutGrid },
        { href: '/track', label: dict.nav.track, icon: PackageSearch },
        { href: '/account', label: dict.nav.account, icon: User },
        { href: '/about', label: dict.nav.about, icon: Info },
        { href: '/contact', label: dict.nav.contact, icon: MessageCircle },
    ];
    return (_jsxs("div", { className: "container-x space-y-10 pb-16 pt-10", children: [_jsx("h1", { className: "font-display text-[length:var(--text-display-md)]", children: dict.more.title }), _jsxs("section", { children: [_jsx("h2", { className: "label mb-3", children: dict.more.pages }), _jsx("ul", { className: "card divide-y divide-line overflow-hidden", children: links.map(({ href: h, label, icon: Icon }) => (_jsx("li", { children: _jsxs(Link, { href: href(locale, h), className: "flex min-h-14 items-center gap-4 px-5 py-3 transition hover:bg-surface-2", children: [_jsx(Icon, { size: 20, "aria-hidden": true, className: "text-brand" }), _jsx("span", { className: "flex-1 font-medium", children: label }), _jsx(ChevronRight, { size: 18, "aria-hidden": true, className: "text-muted rtl:rotate-180" })] }) }, h))) })] }), _jsxs("section", { className: "grid gap-6 sm:grid-cols-2", children: [_jsxs("div", { children: [_jsx("h2", { className: "label mb-3", children: dict.more.language }), _jsx(LocaleSwitch, { full: true, className: "w-full" })] }), _jsxs("div", { children: [_jsx("h2", { className: "label mb-3", children: dict.more.theme }), _jsx(ThemeSegment, {})] })] })] }));
}
