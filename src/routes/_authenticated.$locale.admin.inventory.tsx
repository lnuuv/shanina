import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/inventory')({head:()=>pageHead('Dashboard — Inventory','Manage inventory for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="inventory"/>});
