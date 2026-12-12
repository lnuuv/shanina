import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import Page from "@/storefront/pages/categories";
export const Route=createFileRoute('/$locale/categories')({
 head:()=>pageHead('الأقسام','Find dairy and pantry products by category.'),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('categories',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="categories"/>,
});
