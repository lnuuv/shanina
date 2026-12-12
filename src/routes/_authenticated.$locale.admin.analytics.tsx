import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/analytics')({head:()=>pageHead('Dashboard — Analytics','Manage analytics for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="analytics"/>});
