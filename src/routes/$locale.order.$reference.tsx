import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { CustomerOrderPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/order/$reference')({
 head:()=>pageHead('تفاصيل الطلب','Your Marj Alhamam Dairy order confirmation and progress.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('order',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="order"/>,
});
