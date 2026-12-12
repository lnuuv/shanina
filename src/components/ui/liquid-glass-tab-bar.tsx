import { motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import Link from '@/lib/compat/link';
import { cn } from '@/lib/utils';
export type GlassNavItem={href:string;label:string;icon:LucideIcon;active:boolean;badge?:number};
export function LiquidGlassTabBar({items,mobile=false,className}: {items:GlassNavItem[];mobile?:boolean;className?:string}){
 const reduced=useReducedMotion();
 return <nav className={cn('liquid-nav',mobile?'liquid-nav-mobile':'liquid-nav-desktop',className)} aria-label={mobile?'Quick navigation':'Main navigation'}><ul>{items.map(({href,label,icon:Icon,active,badge})=><li key={href}><Link href={href} aria-label={label} aria-current={active?'page':undefined} className={cn('liquid-nav-item',active&&'is-active')}>
 {active&&<motion.span className="liquid-lens" layoutId={mobile?'mobile-glass-lens':'desktop-glass-lens'} transition={reduced?{duration:0}:{type:'spring',stiffness:280,damping:22}}><span className="liquid-refraction"/><span className="liquid-highlight"/></motion.span>}
 <span className="liquid-icon"><Icon size={19} strokeWidth={1.7}/>{!!badge&&<span className="liquid-badge">{badge>99?'99+':badge}</span>}</span><span className="liquid-label">{label}</span>
 </Link></li>)}</ul></nav>;
}
