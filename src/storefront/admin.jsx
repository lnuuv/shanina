import { Suspense } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useParams,useLocation,Outlet } from '@tanstack/react-router';
import { getAdminSession } from '@/lib/admin/session';
import { getAdminDictionary } from '@/lib/i18n/admin';
import { getStoreConfig } from '@/lib/data/catalog';
import { DEFAULT_CURRENCY } from '@/lib/format';
import { AdminProvider } from '@/components/admin/provider';
import { AdminShell } from '@/components/admin/shell';
import { LanguageFrame } from './layout';
const pages=import.meta.glob('../migrated-admin/**/*.js');
export function AdminFrame(){const params=useParams({strict:false}),locale=params.locale==='en'?'en':'ar';const {data}=useSuspenseQuery({queryKey:['admin-frame'],queryFn:async()=>({session:await getAdminSession(),config:await getStoreConfig()}),retry:false});if(!data.session?.can.team)return <LanguageFrame locale={locale}><div className="store-page-pending">{locale==='ar'?'لا تملك صلاحية الدخول إلى لوحة الفريق':'You do not have access to the team dashboard.'}</div></LanguageFrame>;const s=data.session;return <LanguageFrame locale={locale} config={data.config}><AdminProvider value={{locale,d:getAdminDictionary(locale),can:s.can,currency:data.config?.settings.currency??DEFAULT_CURRENCY,userId:s.userId}}><AdminShell name={s.fullName??''} email={s.email} roles={s.roles}><Suspense fallback={<div className="store-page-pending">{locale==='ar'?'جارٍ التحميل…':'Loading…'}</div>}><Outlet/></Suspense></AdminShell></AdminProvider></LanguageFrame>;}
export function AdminScreen({page='index'}){const params=useParams({strict:false}),location=useLocation();const {data}=useSuspenseQuery({queryKey:['admin-screen',page,params,location.searchStr],retry:false,queryFn:async()=>{try{const load=pages[`../migrated-admin/${page}.js`];if(!load)throw new Error('Page not found');const module=await load();return await module.default({params:Promise.resolve(params),searchParams:Promise.resolve(Object.fromEntries(new URLSearchParams(location.searchStr)))})}catch{return <div role="alert" className="store-page-pending">{params.locale==='ar'?'لا يمكن عرض هذه الصفحة. تحقق من صلاحياتك ثم حاول مرة أخرى.':'This page could not be shown. Check your permissions and try again.'}</div>}}});return data;}
