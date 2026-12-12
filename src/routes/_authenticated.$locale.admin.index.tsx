import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/')({head:()=>pageHead('Dashboard — Index','Manage index for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="index"/>});
