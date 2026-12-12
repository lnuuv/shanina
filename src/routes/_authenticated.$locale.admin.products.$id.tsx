import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/products/$id')({head:()=>pageHead('Dashboard — Products · Details','Manage products · details for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="products/[id]"/>});
