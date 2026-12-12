import { createFileRoute } from '@tanstack/react-router';
import { AdminScreen } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin/settings/team')({head:()=>pageHead('Dashboard — Settings · Team','Manage settings · team for Marj Alhamam Dairy.'),component:()=> <AdminScreen page="settings/team"/>});
