import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from '@/lib/compat/link';
import { notFound } from '@/lib/compat/navigation';
import { ExternalLink } from 'lucide-react';
import { isLocale, pick } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { rpc, RpcError } from '@/lib/admin/rpc';
import { PageHeader } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/product-form';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function EditProductPage({ params }) {
    const { locale, id } = await params;
    if (!isLocale(locale) || !UUID.test(id))
        notFound();
    await requireRole(locale, 'admin');
    const d = getAdminDictionary(locale);
    let product;
    try {
        product = await rpc('admin_product', { p_id: id });
    }
    catch (e) {
        if (e instanceof RpcError && e.key !== 'forbidden')
            notFound();
        throw e;
    }
    const cats = await rpc('admin_categories');
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: pick(product, 'name', locale), subtitle: product.is_active ? undefined : d.products.stateArchived, actions: product.is_active ? _jsxs(Link, { href: `/${locale}/product/${product.slug}`, target: "_blank", className: "btn btn-ghost btn-sm", children: [_jsx(ExternalLink, { size: 14, "aria-hidden": true }), d.products.viewLive] }) : undefined }), _jsx(ProductForm, { product: product, categories: cats }, product.id + String(product.is_active))] }));
}
