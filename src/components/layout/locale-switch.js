'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { usePathname, useSearchParams } from '@/lib/compat/navigation';
import { useLocale } from '@/components/providers/locale';
import { otherLocale } from '@/lib/i18n/config';
/** Same page in the other language (keeps the query string). */
export function useAlternatePath() {
    const pathname = usePathname() || '/';
    const search = useSearchParams();
    const { locale } = useLocale();
    const target = otherLocale(locale);
    const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, '');
    const qs = search?.toString();
    return `/${target}${rest}${qs ? `?${qs}` : ''}`;
}
export function LocaleSwitch({ className = '', full = false }) {
    const { dict, locale } = useLocale();
    const to = useAlternatePath();
    const target = otherLocale(locale);
    return (_jsx(Link, { href: to, hrefLang: target, className: `${full ? 'btn btn-secondary' : 'icon-btn text-sm font-semibold'} ${className}`, title: dict.meta.switchToLabel, prefetch: false, children: full
            ? _jsx("span", { lang: target, children: dict.meta.switchTo })
            : _jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": true, lang: target, children: locale === 'ar' ? 'EN' : 'ع' }), _jsx("span", { className: "sr-only", children: dict.meta.switchToLabel })] }) }));
}
