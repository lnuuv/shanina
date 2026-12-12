import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { Empty, PageHeader, Panel } from '@/components/admin/ui';
import { CategoryDialog, CategoryList } from '@/components/admin/categories';
export default async function CategoriesPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    const s = await requireRole(locale, 'team');
    const d = getAdminDictionary(locale);
    const items = await rpc('admin_categories');
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.categories.title, subtitle: d.categories.deleteHint, actions: s.can.admin ? _jsx(CategoryDialog, {}) : undefined }), _jsx(Panel, { pad: false, className: "max-w-4xl", children: items.length === 0 ? _jsx(Empty, { text: d.categories.empty }) : _jsx(CategoryList, { items: items, canEdit: s.can.admin }) })] }));
}
