import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { notFound } from '@/lib/compat/navigation';
import { isLocale } from '@/lib/i18n/config';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { requireRole } from '@/lib/admin/session';
import { purchasableItems, suppliers } from '@/lib/admin/purchasing';
import { PageHeader, Panel } from '@/components/admin/ui';
import { PoForm } from '@/components/admin/purchasing';
export default async function NewPoPage({ params }) {
    const { locale } = await params;
    if (!isLocale(locale))
        notFound();
    await requireRole(locale, 'warehouse');
    const d = getAdminDictionary(locale);
    const [sups, items] = await Promise.all([suppliers(), purchasableItems()]);
    return (_jsxs(_Fragment, { children: [_jsx(PageHeader, { title: d.purchasing.newPo }), _jsx(Panel, { className: "max-w-5xl", children: _jsx(PoForm, { suppliers: sups, items: items }) })] }));
}
