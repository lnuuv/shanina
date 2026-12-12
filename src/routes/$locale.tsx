import { createFileRoute, Outlet, notFound } from '@tanstack/react-router';
export const Route=createFileRoute('/$locale')({beforeLoad:({params})=>{if(params.locale!=='ar'&&params.locale!=='en')throw notFound();},component:Outlet});
