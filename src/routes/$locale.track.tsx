import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import { TrackPage as Page } from "@/storefront/customer";
export const Route=createFileRoute('/$locale/track')({
 head:()=>pageHead('تتبع الطلب','Track the progress of your Marj Alhamam Dairy order.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('track',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="track"/>,
});
