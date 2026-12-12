import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { CustomerOrderPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/account/orders/$reference')({
 head:()=>pageHead('طلباتي','Details of an order belonging to your account.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('account-order',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="account-order"/>,
});
