import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { LoginPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/login')({
 head:()=>pageHead('تسجيل الدخول','Sign in to your Marj Alhamam Dairy account.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('login',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="login"/>,
});
