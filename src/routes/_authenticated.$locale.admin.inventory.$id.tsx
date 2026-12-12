import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/inventory/$id')({head:()=>pageHead('Dashboard — Inventory · Details','Manage inventory · details for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="inventory/[id]"/>});
