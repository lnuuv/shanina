import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { RegisterPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/register')({
 head:()=>pageHead('إنشاء حساب','Create your account to order and track dairy deliveries.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('register',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="register"/>,
});
