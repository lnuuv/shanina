import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { AtSign, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { href, isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { displayPhone, telHref, whatsappHref } from '@/lib/format';
import { businessJsonLd, JsonLd } from '@/lib/seo';
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
function instagramHandle(url) {
    const name = /instagram\.com\/([^/?#]+)/.exec(url)?.[1];
    return name ? `@${name}` : 'Instagram';
}
/** Every channel shown here comes from Settings → Contact; nothing is shown that the store has not entered. */
export default function ContactPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    const s = config?.settings ?? {};
    const c = s.contact;
    const address = locale === 'ar' ? c?.address_ar : c?.address_en;
    const days = s.hours?.days;
    const instagram = typeof s.social?.instagram === 'string' && s.social.instagram.startsWith('https://') ? s.social.instagram : null;
    const channels = [
        c?.whatsapp && { icon: MessageCircle, label: dict.contact.whatsapp, value: displayPhone(c.whatsapp), href: whatsappHref(c.whatsapp), ltr: true },
        c?.phone && { icon: Phone, label: dict.contact.phone, value: displayPhone(c.phone), href: telHref(c.phone), ltr: true },
        instagram && { icon: AtSign, label: dict.contact.instagram, value: instagramHandle(instagram), href: instagram, ltr: true },
        c?.email && { icon: Mail, label: dict.contact.email, value: c.email, href: `mailto:${c.email}`, ltr: true },
        address && { icon: MapPin, label: dict.contact.address, value: address, href: c?.map_url || undefined, ltr: false },
    ].filter(Boolean);
    return (_jsxs("div", { className: "container-x pb-20 pt-10 md:pt-16", children: [_jsx(JsonLd, { data: businessJsonLd(s, locale) }), _jsxs("header", { className: "mb-14 max-w-2xl", children: [_jsx("p", { className: "eyebrow mb-3", children: dict.nav.contact }), _jsx("h1", { className: "font-display text-[length:var(--text-display-lg)] leading-[1.02]", children: dict.contact.title }), _jsx("p", { className: "mt-4 text-lg text-ink-soft", children: dict.contact.lede })] }), _jsxs("div", { className: "grid gap-10 lg:grid-cols-[1.4fr_1fr]", children: [_jsx("div", { children: channels.length === 0 ? (_jsx("p", { className: "rounded-[var(--radius-xl)] border border-dashed border-line-strong p-8 text-ink-soft", children: dict.contact.notSet })) : (_jsx("ul", { className: "grid gap-4 sm:grid-cols-2", children: channels.map(({ icon: Icon, label, value, href: h, ltr }) => (_jsx("li", { children: _jsxs("a", { href: h, target: h?.startsWith('http') ? '_blank' : undefined, rel: h?.startsWith('http') ? 'noopener noreferrer' : undefined, className: "card group flex h-full flex-col gap-6 p-6 transition hover:border-line-strong", children: [_jsx("span", { className: "grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand", children: _jsx(Icon, { size: 20, "aria-hidden": true }) }), _jsxs("span", { children: [_jsx("span", { className: "block text-sm text-muted", children: label }), _jsx("span", { className: `mt-1 block break-all text-lg font-semibold ${ltr ? 'num ltr inline-block' : ''}`, children: value })] })] }) }, label))) })) }), _jsxs("aside", { className: "space-y-6", children: [days && Object.keys(days).length > 0 && (_jsxs("div", { className: "card p-6", children: [_jsxs("h2", { className: "mb-4 flex items-center gap-2 font-display text-xl", children: [_jsx(Clock, { size: 18, "aria-hidden": true }), " ", dict.contact.hours] }), _jsx("dl", { className: "divide-y divide-line text-sm", children: DAYS.filter((d) => days[d]).map((d) => (_jsxs("div", { className: "flex justify-between py-2.5", children: [_jsx("dt", { children: dict.contact.days[d] }), _jsx("dd", { className: "num", children: days[d]?.closed ? dict.contact.closedDay : _jsxs("span", { className: "ltr inline-block", children: [days[d]?.open, "\u2013", days[d]?.close] }) })] }, d))) })] })), _jsxs("div", { className: "card bg-surface-2 p-6", children: [_jsx("h2", { className: "font-display text-xl", children: dict.contact.orderHelp }), _jsx(Link, { href: href(locale, '/track'), className: "btn btn-primary mt-4", children: dict.contact.orderHelpCta })] })] })] })] }));
}
