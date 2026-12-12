import { jsx as _jsx } from "react/jsx-runtime";
import { LiquidGlassTabBar } from '@/components/ui/liquid-glass-tab-bar';
'use client';
import { usePathname } from '@/lib/compat/navigation';
import { Home, LayoutGrid, MoreHorizontal, PackageSearch, ShoppingBag } from 'lucide-react';
import { useCart } from '@/components/cart/cart-context';
import { useLocale } from '@/components/providers/locale';
import { href } from '@/lib/i18n/config';
/** Bottom navigation for phones and tablets (below lg, where the header links are hidden): Home · Shop · Cart · Track · More */
export function BottomNav() {
    const { locale, dict } = useLocale();
    const { count, ready } = useCart();
    const pathname = usePathname() || '';
    const items = [
        { href: '', label: dict.nav.home, icon: Home, exact: true },
        { href: '/shop', label: dict.nav.shop, icon: LayoutGrid },
        { href: '/cart', label: dict.nav.cart, icon: ShoppingBag, badge: ready ? count : 0 },
        { href: '/track', label: dict.nav.track, icon: PackageSearch },
        { href: '/more', label: dict.nav.more, icon: MoreHorizontal },
    ];
    return _jsx(LiquidGlassTabBar, { mobile: true, items: items.map(({ href: h, label, icon, exact, badge }) => ({ href: href(locale, h || '/'), label, icon, badge, active: exact ? pathname === href(locale, h || '/') : pathname.startsWith(href(locale, h || '/')) })) });
}
