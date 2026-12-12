import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/customers')({head:()=>pageHead('Dashboard — Customers','Manage customers for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="customers"/>});
