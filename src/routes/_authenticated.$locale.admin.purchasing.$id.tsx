import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/purchasing/$id')({head:()=>pageHead('Dashboard — Purchasing · Details','Manage purchasing · details for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="purchasing/[id]"/>});
