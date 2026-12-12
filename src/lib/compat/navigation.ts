import { useQueryClient } from '@tanstack/react-query';
import { useRouter as useTanstackRouter, useLocation } from '@tanstack/react-router';
export function usePathname(){return useLocation().pathname;}
export function useSearchParams(){const location=useLocation();return new URLSearchParams(location.searchStr);}
export function useRouter(){const router=useTanstackRouter();const queryClient=useQueryClient();return {push:(href:string)=>router.navigate({href}),replace:(href:string)=>router.navigate({href,replace:true}),refresh:async()=>{await queryClient.invalidateQueries();await router.invalidate()},back:()=>router.history.back()};}
export function redirect(href:string):never{if(typeof window!=='undefined')window.location.assign(href);throw new Error('Redirecting');}
export function notFound():never{throw new Error('Page not found');}
