import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { Download, Users } from 'lucide-react';
import { isLocale } from '@/lib/i18n/config';
import { getDictionary } from '@/lib/i18n';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { onlinePaymentOperational } from '@/lib/payments';
import { PageHeader, Panel } from '@/components/admin/ui';
import { AnnouncementsForm, HoursForm, PurgeButton, SettingsSection } from '@/components/admin/settings';
export default async function SettingsPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const days = getDictionary(locale).contact.days;
    const [{ settings: s }, subs] = await Promise.all([rpc('admin_settings'), rpc('admin_newsletter')]);
    const t = d.settings;
    const sec = t.sections;
    const online = onlinePaymentOperational();
    const nav = [['business', sec.business], ['contact', sec.contact], ['location', locale === 'ar' ? 'موقع المتجر' : 'Store location'], ['hours', sec.hours], ['ordering', sec.ordering], ['payment', sec.payment],
        ['tax', sec.tax], ['story', sec.story], ['seo', sec.seo], ['announcements', sec.announcements], ['inventory', sec.inventory], ['danger', sec.danger]];
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: t.title, subtitle: t.subtitle, actions: _jsxs(Link, { href: `/${locale}/admin/settings/team`, className: "btn btn-secondary btn-sm", children: [_jsx(Users, { size: 15, "aria-hidden": true }), d.nav.team] }) }), _jsxs("div", { className: "grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]", children: [_jsx("nav", { "aria-label": t.title, className: "hidden lg:block", children: _jsx("ul", { className: "sticky top-20 space-y-0.5 text-sm", children: nav.map(([id, label]) => _jsx("li", { children: _jsx("a", { href: `#${id}`, className: "block rounded-[var(--radius-sm)] px-3 py-1.5 text-muted hover:bg-surface-2 hover:text-ink", children: label }) }, id)) }) }), _jsxs("div", { className: "max-w-3xl space-y-6 [&>section]:scroll-mt-20", children: [_jsx(Panel, { id: "business", title: sec.business, children: _jsx(SettingsSection, { settingKey: "brand", value: s.brand, fields: [
                                        { name: 'name_en', label: t.nameEn, dir: 'ltr' }, { name: 'name_ar', label: t.nameAr, dir: 'rtl' },
                                        { name: 'tagline_en', label: t.taglineEn, dir: 'ltr' }, { name: 'tagline_ar', label: t.taglineAr, dir: 'rtl' },
                                        { name: 'since', label: t.since, type: 'number', min: 1900, max: 2100 },
                                    ] }) }), _jsx(Panel, { id: "location", title: locale === "ar" ? "موقع المتجر" : "Store location", children: _jsx(SettingsSection, { settingKey: "location", value: s.location, fields: [{name:"url",label:locale==="ar"?"رابط خرائط Google":"Google Maps URL",type:"url",dir:"ltr",wide:true},{name:"display_name",label:locale==="ar"?"اسم الموقع":"Display name",dir:"ltr"},{name:"address",label:locale==="ar"?"العنوان":"Address",wide:true},{name:"coordinates",label:locale==="ar"?"الإحداثيات":"Coordinates",dir:"ltr"}] }) }), _jsxs(Panel, { id: "contact", title: sec.contact, children: [_jsx(SettingsSection, { settingKey: "contact", value: s.contact, fields: [
                                            { name: 'phone', label: t.phone, type: 'tel', dir: 'ltr' }, { name: 'whatsapp', label: t.whatsapp, type: 'tel', dir: 'ltr' },
                                            { name: 'email', label: t.email, type: 'email', dir: 'ltr' }, { name: 'map_url', label: t.mapUrl, type: 'url', dir: 'ltr' },
                                            { name: 'address_en', label: t.addressEn, dir: 'ltr' }, { name: 'address_ar', label: t.addressAr, dir: 'rtl' },
                                        ] }), _jsxs("div", { className: "mt-6 border-t border-line pt-5", children: [_jsx("p", { className: "mb-3 text-sm font-medium", children: t.social }), _jsx(SettingsSection, { settingKey: "social", value: s.social, fields: [
                                                    { name: 'instagram', label: 'Instagram', type: 'url', dir: 'ltr' }, { name: 'facebook', label: 'Facebook', type: 'url', dir: 'ltr' },
                                                    { name: 'tiktok', label: 'TikTok', type: 'url', dir: 'ltr' }, { name: 'x', label: 'X', type: 'url', dir: 'ltr' },
                                                ] })] })] }), _jsx(Panel, { id: "hours", title: sec.hours, children: _jsx(HoursForm, { value: s.hours, dayNames: days }) }), _jsx(Panel, { id: "ordering", title: sec.ordering, children: _jsx(SettingsSection, { settingKey: "orders", value: s.orders, fields: [
                                        { name: 'accepting', label: t.accepting, type: 'checkbox' }, { name: 'enforce_hours', label: t.enforceHours, type: 'checkbox' },
                                        { name: 'paused_message_en', label: t.pausedEn, dir: 'ltr', wide: true }, { name: 'paused_message_ar', label: t.pausedAr, dir: 'rtl', wide: true },
                                        { name: 'max_quantity', label: t.maxQty, type: 'number', min: 1 }, { name: 'max_items', label: t.maxItems, type: 'number', min: 1 },
                                    ] }) }), _jsx(Panel, { id: "payment", title: sec.payment, children: _jsx(SettingsSection, { settingKey: "payment", value: s.payment, note: !online ? _jsx("p", { className: "rounded-[var(--radius-sm)] bg-warning-soft px-3 py-2 text-sm text-warning", children: t.onlineUnavailable }) : undefined, fields: [{ name: 'cash_enabled', label: t.cash, type: 'checkbox' }, { name: 'online_enabled', label: t.online, type: 'checkbox', disabled: !online }] }) }), _jsx(Panel, { id: "tax", title: sec.tax, children: _jsx(SettingsSection, { settingKey: "tax", value: s.tax, fields: [
                                        { name: 'rate', label: t.taxRate, type: 'percent', min: 0 }, { name: 'inclusive', label: t.taxInclusive, type: 'checkbox' },
                                        { name: 'apply_to_fee', label: t.taxApplyFee, type: 'checkbox' }, { name: 'confirmed', label: t.taxConfirmed, type: 'checkbox' },
                                    ] }) }), _jsx(Panel, { id: "story", title: sec.story, children: _jsx(SettingsSection, { settingKey: "story", value: s.story, fields: [
                                        { name: 'title_en', label: t.titleEn, dir: 'ltr', wide: true }, { name: 'title_ar', label: t.titleAr, dir: 'rtl', wide: true },
                                        { name: 'body_en', label: t.bodyEn, type: 'textarea', dir: 'ltr' }, { name: 'body_ar', label: t.bodyAr, type: 'textarea', dir: 'rtl' },
                                        { name: 'confirmed', label: t.storyConfirmed, type: 'checkbox' },
                                    ] }) }), _jsx(Panel, { id: "seo", title: sec.seo, children: _jsx(SettingsSection, { settingKey: "seo", value: s.seo, fields: [
                                        { name: 'title_en', label: t.seoTitleEn, dir: 'ltr', wide: true }, { name: 'title_ar', label: t.seoTitleAr, dir: 'rtl', wide: true },
                                        { name: 'description_en', label: t.seoDescEn, type: 'textarea', dir: 'ltr' }, { name: 'description_ar', label: t.seoDescAr, type: 'textarea', dir: 'rtl' },
                                    ] }) }), _jsx(Panel, { id: "announcements", title: sec.announcements, children: _jsx(AnnouncementsForm, { value: s.announcements }) }), _jsx(Panel, { id: "inventory", title: sec.inventory, children: _jsx(SettingsSection, { settingKey: "inventory", value: s.inventory, fields: [{ name: 'expiry_alert_days', label: t.expiryAlertDays, type: 'number', min: 0 }] }) }), _jsxs(Panel, { id: "danger", title: sec.danger, children: [_jsx("p", { className: "mb-4 text-sm text-muted", children: t.purgeHint }), _jsx(PurgeButton, {}), _jsxs("div", { className: "mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-sm", children: [_jsxs("span", { children: [t.newsletter, ": ", _jsx("span", { className: "num font-medium", children: subs.filter((x) => !x.unsubscribed_at).length })] }), _jsxs("a", { href: "/api/admin/newsletter", className: "btn btn-ghost btn-sm", download: true, children: [_jsx(Download, { size: 15, "aria-hidden": true }), t.exportCsv] })] })] })] })] })] }));
}
