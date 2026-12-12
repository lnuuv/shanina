import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/orders/$id')({head:()=>pageHead('Dashboard — Orders · Details','Manage orders · details for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="orders/[id]"/>});
