'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { Dialog } from './controls';
import { ImageField } from './media';
import { StatusPill } from './ui';
import { ProductVisual } from '@/components/product/product-visual';
import { pick } from '@/lib/i18n/config';
import { fmt } from '@/lib/i18n';
import { mediaUrl } from '@/lib/env';
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);
export function CategoryDialog({ category }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const [image, setImage] = useState(category?.image_path ?? null);
    const [slug, setSlug] = useState(category?.slug ?? '');
    const [touched, setTouched] = useState(Boolean(category));
    return (_jsx(Dialog, { title: category ? `${d.common.edit} · ${pick(category, 'name', locale)}` : d.categories.new, trigger: (open) => category
            ? _jsx("button", { type: "button", onClick: open, className: "icon-btn h-8 w-8", "aria-label": `${d.common.edit}: ${pick(category, 'name', locale)}`, children: _jsx(Pencil, { size: 15, "aria-hidden": true }) })
            : _jsxs("button", { type: "button", onClick: open, className: "btn btn-primary btn-sm", children: [_jsx(Plus, { size: 15, "aria-hidden": true }), d.categories.new] }), children: (close) => (_jsxs("form", { className: "grid gap-4 sm:grid-cols-2", onSubmit: async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const payload = {
                    id: category?.id, slug, name_en: f.get('name_en'), name_ar: f.get('name_ar'), description_en: f.get('description_en'), description_ar: f.get('description_ar'),
                    image_path: image ?? '', visual: category?.visual ?? {}, is_active: f.get('is_active') === 'on', sort_order: category?.sort_order,
                };
                if (await run('saveCategory', { payload }))
                    close();
            }, children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.nameEn }), _jsx("input", { name: "name_en", required: true, minLength: 2, dir: "ltr", defaultValue: category?.name_en, className: "input a-input", onChange: (e) => { if (!touched)
                                setSlug(slugify(e.target.value)); } })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.common.nameAr }), _jsx("input", { name: "name_ar", required: true, minLength: 2, dir: "rtl", defaultValue: category?.name_ar, className: "input a-input" })] }), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.common.slug }), _jsx("input", { required: true, pattern: "[a-z0-9]+(-[a-z0-9]+)*", dir: "ltr", value: slug, onChange: (e) => { setTouched(true); setSlug(e.target.value.toLowerCase()); }, className: "input a-input font-mono text-sm" })] }), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.common.descriptionEn }), _jsx("textarea", { name: "description_en", dir: "ltr", rows: 2, defaultValue: category?.description_en, className: "input a-input min-h-16 py-2" })] }), _jsxs("label", { className: "sm:col-span-2", children: [_jsx("span", { className: "a-label", children: d.common.descriptionAr }), _jsx("textarea", { name: "description_ar", dir: "rtl", rows: 2, defaultValue: category?.description_ar, className: "input a-input min-h-16 py-2" })] }), _jsx("div", { className: "sm:col-span-2", children: _jsx(ImageField, { label: d.common.image, value: image, onChange: setImage, folder: "categories" }) }), _jsxs("label", { className: "flex items-center gap-2 text-sm", children: [_jsx("input", { name: "is_active", type: "checkbox", defaultChecked: category?.is_active ?? true, className: "h-4 w-4 accent-[var(--brand)]" }), d.common.visible] }), _jsxs("div", { className: "flex justify-end gap-2 sm:col-span-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: busy, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.common.save] })] })] })) }));
}
export function CategoryList({ items, canEdit }) {
    const { d, locale } = useAdmin();
    const { run, busy } = useMutation();
    const move = (i, dir) => {
        const ids = items.map((c) => c.id);
        const j = i + dir;
        if (j < 0 || j >= ids.length)
            return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        run('reorderCategories', { p_ids: ids }, { success: false });
    };
    return (_jsx("ul", { className: "divide-y divide-line", children: items.map((c, i) => {
            const img = mediaUrl(c.image_path);
            return (_jsxs("li", { className: "flex items-center gap-4 px-5 py-3.5", children: [canEdit && (_jsxs("div", { className: "flex flex-col", children: [_jsx("button", { type: "button", disabled: busy || i === 0, onClick: () => move(i, -1), className: "icon-btn h-6 w-6 disabled:opacity-30", "aria-label": `${d.common.moveUp}: ${pick(c, 'name', locale)}`, children: _jsx(ArrowUp, { size: 14, "aria-hidden": true }) }), _jsx("button", { type: "button", disabled: busy || i === items.length - 1, onClick: () => move(i, 1), className: "icon-btn h-6 w-6 disabled:opacity-30", "aria-label": `${d.common.moveDown}: ${pick(c, 'name', locale)}`, children: _jsx(ArrowDown, { size: 14, "aria-hidden": true }) })] })), _jsx("span", { className: "h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2", children: img ? _jsx("img", { src: img, alt: "", className: "h-full w-full object-cover" }) : _jsx(ProductVisual, { visual: c.visual, size: "thumb" }) }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("p", { className: "truncate font-medium", children: [pick(c, 'name', locale), " ", _jsxs("span", { className: "text-sm font-normal text-muted", children: ["\u00B7 ", locale === 'ar' ? c.name_en : c.name_ar] })] }), _jsxs("p", { className: "num truncate text-xs text-muted", children: ["/", c.slug, " \u00B7 ", fmt(d.categories.products, { n: c.product_count }), c.product_count !== c.active_products ? ` (${c.active_products} ${d.products.stateActive})` : ''] })] }), _jsx(StatusPill, { status: c.is_active ? 'ok' : 'empty', label: c.is_active ? d.common.visible : d.common.hidden }), canEdit && (_jsxs("div", { className: "flex items-center", children: [_jsx(CategoryDialog, { category: c }), _jsx("button", { type: "button", disabled: busy || c.product_count > 0, title: c.product_count > 0 ? d.categories.deleteHint : undefined, className: "icon-btn h-8 w-8 text-danger disabled:opacity-30", "aria-label": `${d.common.delete}: ${pick(c, 'name', locale)}`, onClick: () => { if (window.confirm(`${d.common.delete}: ${pick(c, 'name', locale)}\n${d.common.areYouSure}`))
                                    run('deleteCategory', { p_id: c.id }); }, children: _jsx(Trash2, { size: 15, "aria-hidden": true }) })] }))] }, c.id));
        }) }));
}
