import { useEffect } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams, useLocation } from '@tanstack/react-router';
import { LocaleProvider } from '@/components/providers/locale';
import { ThemeProvider } from '@/components/providers/theme';
import { CartProvider } from '@/components/cart/cart-context';
import { CartDrawer } from '@/components/cart/cart-drawer';
import { AnnouncementBar } from '@/components/layout/announcement-bar';
import { SiteHeader } from '@/components/layout/site-header';
import { BottomNav } from '@/components/layout/bottom-nav';
import { SiteFooter } from '@/components/layout/site-footer';
import { getDictionary } from '@/lib/i18n';
import { brandName } from '@/lib/seo';
import { DEFAULT_CURRENCY } from '@/lib/format';
import { storeQuery } from './queries';
export function LanguageFrame({locale='ar',config=null,children}){const settings=config?.settings??{},dict=getDictionary(locale);useEffect(()=>{document.documentElement.lang=locale;document.documentElement.dir=locale==='ar'?'rtl':'ltr'},[locale]);return <ThemeProvider initial={null}><LocaleProvider value={{locale,dict,currency:settings.currency??DEFAULT_CURRENCY}}>{children}</LocaleProvider></ThemeProvider>;}
export function StoreFrame({locale='ar',config=null,categories=[],children}){const settings=config?.settings??{},dict=getDictionary(locale);const zones=config?.zones??[];const mins=(config?.order_types??[]).map(t=>t.needs_address&&zones.length?Math.min(...zones.map(z=>Math.max(Number(t.min_order)||0,Number(z.min_order)||0))):Number(t.min_order)||0);return <LanguageFrame locale={locale} config={config}><CartProvider minOrder={mins.length?Math.min(...mins):0}><a href="#main" className="sr-only focus:not-sr-only">{dict.meta.skip}</a><AnnouncementBar items={settings.announcements??[]}/><SiteHeader brandName={brandName(settings,locale)}/><main id="main" className="pb-[var(--bottom-nav-h)] lg:pb-0">{children}</main><SiteFooter locale={locale} dict={dict} settings={settings} categories={categories}/><BottomNav/><CartDrawer/></CartProvider></LanguageFrame>;}
export function PageView({Page,kind='home'}){const params=useParams({strict:false});const locale=params.locale==='en'?'en':'ar';const location=useLocation();const search=Object.fromEntries(new URLSearchParams(location.searchStr));const slug=params.slug??'';const {data}=useSuspenseQuery(storeQuery(kind,search,slug));return <StoreFrame locale={locale} config={data.config} categories={data.categories}><Page locale={locale} {...data} search={search} slug={slug}/></StoreFrame>;}
