import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/purchasing')({head:()=>pageHead('Dashboard — Purchasing','Manage purchasing for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="purchasing"/>});
