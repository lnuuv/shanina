import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { storeQuery, pageHead } from '@/storefront/queries';
import Page from "@/storefront/pages/about";
import assets from "@/assets/brand-assets.json";
export const Route=createFileRoute('/$locale/about')({
 head:()=>pageHead('حكايتنا','Our story since 1987 and the Marj Al-Hamam Dairy store location.',assets["/brand/logo-original.webp"]),
 loaderDeps:({search})=>search,
 loader:({context,params,location})=>context.queryClient.ensureQueryData(storeQuery('about',Object.fromEntries(new URLSearchParams(location.searchStr)),'')),
 component:()=> <PageView Page={Page} kind="about"/>,
});
