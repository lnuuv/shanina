import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { CheckoutPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/checkout')({
 head:()=>pageHead('إتمام الطلب','Confirm delivery details and pay cash when your dairy order arrives.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('checkout',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="checkout"/>,
});
