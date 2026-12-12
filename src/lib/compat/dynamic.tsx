import { lazy, Suspense, type ComponentType } from 'react';
import { ClientOnly } from '@tanstack/react-router';
export default function dynamic<P extends object>(load:()=>Promise<{default:ComponentType<P>}>,options?:{ssr?:boolean}){const Component=lazy(load);return function Dynamic(props:P){return <ClientOnly fallback={null}><Suspense fallback={null}><Component {...props}/></Suspense></ClientOnly>;};}
