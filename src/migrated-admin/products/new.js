import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc } from '@/lib/admin/rpc';
import { PageHeader } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/product-form';
export default async function NewProductPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    const cats = await rpc('admin_categories');
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.products.new }), _jsx(ProductForm, { categories: cats })] }));
}
