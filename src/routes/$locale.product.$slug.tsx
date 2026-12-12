import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import Page from "@/storefront/pages/product-slug";
export const Route=createFileRoute('/$locale/product/$slug')({
 head:()=>pageHead('تفاصيل المنتج','Product details, sizes, availability, and ordering from Marj Alhamam Dairy.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('product',Object.fromEntries(new URLSearchParams(location.searchStr)),params.slug)),
 component:()=> <PageView Page={Page} kind="product"/>,
});
