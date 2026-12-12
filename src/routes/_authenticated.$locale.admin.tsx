import { createFileRoute } from '@tanstack/react-router';
import { AdminFrame } from '@/storefront/admin';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/_authenticated/$locale/admin')({head:()=>pageHead('Team dashboard','Manage Marj Alhamam Dairy orders, inventory, and store settings.'),component:AdminFrame});
