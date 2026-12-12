import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { AccountPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/account')({
 head:()=>pageHead('حسابي','Your profile and personal dairy order history.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('account',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="account"/>,
});
