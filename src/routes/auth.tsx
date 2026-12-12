import { createFileRoute } from '@tanstack/react-router';
import { PageView } from '@/storefront/layout';
import { LoginPage } from '@/storefront/customer';
import { storeQuery,pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/auth')({head:()=>pageHead('Sign in','Sign in to Marj Alhamam Dairy.'),loader:({context})=>context.queryClient.ensureQueryData(storeQuery('login')),component:()=> <PageView Page={LoginPage} kind="login"/>});
