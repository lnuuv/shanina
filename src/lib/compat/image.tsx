import type { ImgHTMLAttributes } from 'react';
import assets from '@/assets/brand-assets.json';
type Props=Omit<ImgHTMLAttributes<HTMLImageElement>,'src'> & {src:string;fill?:boolean;priority?:boolean;quality?:number;unoptimized?:boolean};
export default function Image({src,fill,priority,quality,unoptimized,className='',...props}:Props){const mapped=(assets as Record<string,string>)[src]??src;return <img {...props} src={mapped} className={`${fill?'absolute inset-0 h-full w-full ':''}${className}`} loading={priority?'eager':'lazy'} decoding="async" />;}
