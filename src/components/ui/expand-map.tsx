import { useState, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'framer-motion';
import { Map, MapPin, ExternalLink, Expand, Minimize } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { validLocationUrl } from '@/lib/location';
export interface LocationMapProps{location?:string;coordinates?:string;address?:string;url?:string;className?:string;}
export function LocationMap({location='Marj Al-Hamam Dairy',coordinates='',address='',url='',className}:LocationMapProps){
 const [expanded,setExpanded]=useState(false);const ref=useRef<HTMLDivElement>(null);const reduced=useReducedMotion();
 const x=useMotionValue(0),y=useMotionValue(0);const rx=useSpring(useTransform(y,[-50,50],[8,-8]),{stiffness:300,damping:30});const ry=useSpring(useTransform(x,[-50,50],[-8,8]),{stiffness:300,damping:30});
 return <div className={cn('location-map-wrap',className)}><motion.div ref={ref} className={cn('location-map',expanded&&'is-expanded')} layout transition={reduced?{duration:0}:{type:'spring',stiffness:400,damping:35}} style={reduced?{}:{rotateX:rx,rotateY:ry}} onPointerMove={e=>{if(e.pointerType!=='mouse'||reduced)return;const r=ref.current?.getBoundingClientRect();if(!r)return;x.set((e.clientX-r.left-r.width/2)*.25);y.set((e.clientY-r.top-r.height/2)*.25)}} onPointerLeave={()=>{x.set(0);y.set(0)}}>
 <svg className="location-map-roads" viewBox="0 0 360 280" preserveAspectRatio="none" aria-hidden="true"><path d="M0 98H360M0 182H360M108 0V280M252 0V280"/><path className="minor-road" d="M0 56H360M0 140H360M0 224H360M54 0V280M162 0V280M198 0V280M306 0V280"/><g className="map-building"><rect x="35" y="115" width="53" height="48" rx="3"/><rect x="123" y="42" width="35" height="40" rx="3"/><rect x="276" y="202" width="58" height="53" rx="3"/><rect x="274" y="26" width="37" height="63" rx="3"/></g></svg>
 <MapPin className="location-map-pin" size={36}/><Button variant="map" className="location-map-toggle" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-label={expanded?'Collapse location map':'Expand location map'}><span className="map-top"><Map size={19}/>{expanded?<Minimize size={16}/>:<Expand size={16}/>}</span><span className="map-bottom"><strong>{location}</strong>{expanded&&<><span>{address}</span><span dir="ltr">{coordinates}</span></>}</span></Button>
 </motion.div>{validLocationUrl(url)&&<a className="location-map-link" href={url} target="_blank" rel="noopener noreferrer">Open in Google Maps <ExternalLink size={13}/></a>}</div>;
}
