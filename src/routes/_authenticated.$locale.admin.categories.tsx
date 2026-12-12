import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/categories')({head:()=>pageHead('Dashboard — Categories','Manage categories for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="categories"/>});
