import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/customers/$id')({head:()=>pageHead('Dashboard — Customers · Details','Manage customers · details for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="customers/[id]"/>});
