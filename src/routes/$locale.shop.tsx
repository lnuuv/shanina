import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import Page from "@/storefront/pages/shop";
export const Route=createFileRoute('/$locale/shop')({
 head:()=>pageHead('المتجر','Browse cheese, labneh, olives, and pantry products from Marj Alhamam Dairy.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('shop',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="shop"/>,
});
