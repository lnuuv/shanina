import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { LocationMap } from '@/components/ui/expand-map';
import { GlassReveal21st } from '@/components/ui/liquid-glass-logo-reveal';
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { href, isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { brandName } from '@/lib/seo';
import { Reveal } from '@/components/ui/reveal';
/** Our story: only text the business has entered in Settings → Story, plus verifiable facts. */
export default function AboutPage({ locale, config, home, categories: loadedCategories, result: loadedResult, product: loadedProduct, search: sp, slug }) {
    if (!isLocale(locale))
        notFound();
    const dict = getDictionary(locale);
    const s = config?.settings ?? {};
    const story = s.story;
    const since = s.brand?.since;
    const name = brandName(s, locale);
    return (_jsxs(_Fragment, { children: [_jsx("section", { className: "relative overflow-hidden", children: _jsxs("div", { className: "container-x grid items-center gap-12 pb-20 pt-12 md:grid-cols-[1.2fr_1fr] md:pb-28 md:pt-20", children: [_jsxs(Reveal, { children: [_jsx("p", { className: "eyebrow mb-5", children: dict.about.eyebrow }), _jsx("h1", { className: "font-display text-[length:var(--text-display-lg)] leading-[1.02]", children: (locale === 'ar' ? story?.title_ar : story?.title_en) || name }), story && _jsx("p", { className: "mt-8 max-w-[60ch] text-lg leading-relaxed text-ink-soft md:text-xl", children: locale === 'ar' ? story.body_ar : story.body_en }), _jsx(LocationMap, { className: "mt-8", location: s.location?.display_name ?? "Marj Al-Hamam Dairy", address: s.location?.address ?? "", coordinates: s.location?.coordinates ?? "", url: s.location?.url ?? "" }), _jsx(Link, { href: href(locale, '/shop'), className: "btn btn-primary btn-lg mt-10", children: dict.actions.shopNow })] }), _jsxs(Reveal, { delay: 0.05, className: "relative mx-auto aspect-square w-full max-w-[440px]", children: [_jsx("div", { "aria-hidden": true, className: "absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_45%,var(--brand-soft),transparent_68%)]" }), _jsx("div", { className: "absolute inset-[12%] rounded-full shadow-[0_40px_80px_-40px_rgb(var(--shadow-color)/0.6)]", children: _jsx(GlassReveal21st, { className: "h-full w-full overflow-hidden rounded-full", tileSize: 300, loop: false }) }), since && _jsxs("span", { className: "num absolute -bottom-2 end-4 rounded-full bg-ink px-5 py-2 font-display text-lg text-bg", children: [dict.about.since, " ", since] })] })] }) }), _jsx("section", { className: "border-t border-line bg-surface-2/50 py-20", children: _jsxs("div", { className: "container-x", children: [_jsx("h2", { className: "mb-10 font-display text-3xl", children: dict.about.factsTitle }), _jsxs("dl", { className: "grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line sm:grid-cols-3", children: [_jsx(Fact, { label: dict.about.name, value: name }), since && _jsx(Fact, { label: dict.about.founded, value: String(since), num: true }), s.payment?.cash_enabled && _jsx(Fact, { label: dict.about.ordering, value: dict.about.orderingValue })] })] }) })] }));
}
function Fact({ label, value, num }) {
    return (_jsxs("div", { className: "bg-bg p-8", children: [_jsx("dt", { className: "text-sm text-muted", children: label }), _jsx("dd", { className: `mt-3 font-display text-3xl ${num ? 'num' : ''}`, children: value })] }));
}
