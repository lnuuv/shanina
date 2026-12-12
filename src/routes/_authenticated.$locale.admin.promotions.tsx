import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/promotions')({head:()=>pageHead('Dashboard — Promotions','Manage promotions for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="promotions"/>});
