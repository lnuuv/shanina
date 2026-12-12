import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import Page from "@/storefront/pages/contact";
export const Route=createFileRoute('/$locale/contact')({
 head:()=>pageHead('تواصل معنا','Contact Marj Alhamam Dairy about products and orders.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('contact',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="contact"/>,
});
