import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/products/new')({head:()=>pageHead('Dashboard — Products · New','Manage products · new for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="products/new"/>});
