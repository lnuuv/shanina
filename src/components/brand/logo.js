import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Image from '@/lib/compat/image';
import Link from '@/lib/compat/link';
import { href } from '@/lib/i18n/config';
/** The official badge, untouched, with the bilingual wordmark set beside it. */
export function BrandMark({ locale, name, size = 44, wordmark = true, className = '' }) {
    return (_jsxs(Link, { href: href(locale), className: `group inline-flex items-center gap-3 ${className}`, "aria-label": wordmark ? undefined : name, children: [_jsx(Image, { src: "/brand/logo-256.webp", alt: "", width: size, height: size, priority: true, className: "shrink-0 rounded-full transition-transform duration-700 ease-[var(--ease-out-soft)] group-hover:rotate-[-8deg]" }), wordmark && (_jsxs("span", { className: "brand-wordmark flex flex-col leading-none", children: [_jsx("span", { className: "font-display text-[1.05rem] font-semibold tracking-tight text-ink sm:text-lg", children: locale === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam' }), _jsx("span", { className: "mt-1 text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-muted rtl:tracking-normal rtl:text-[0.7rem]", children: locale === 'ar' ? 'Marj Alhamam Dairy' : 'Dairy · Since 1987' })] }))] }));
}
