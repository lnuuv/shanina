import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/inventory/report')({head:()=>pageHead('Dashboard — Inventory · Report','Manage inventory · report for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="inventory/report"/>});
