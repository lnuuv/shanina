import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/purchasing/new')({head:()=>pageHead('Dashboard — Purchasing · New','Manage purchasing · new for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="purchasing/new"/>});
