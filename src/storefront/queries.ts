import { queryOptions } from '@tanstack/react-query';
import { readCatalog } from '@/lib/data/catalog.functions';
import type { StoreConfig, Category, HomeData, CatalogPage, ProductDetail } from '@/lib/types';
export function storeQuery(kind:string,search:Record<string,string>={},slug='') {return queryOptions({queryKey:['storefront',kind,search,slug],staleTime:30_000,queryFn:async()=>{
 const [config,categories]=await Promise.all([readCatalog({data:{kind:'config'}}).then(text=>JSON.parse(text) as StoreConfig|null),readCatalog({data:{kind:'categories'}}).then(text=>JSON.parse(text) as Category[])]);
 let home:HomeData|null=null,result:CatalogPage|null=null,product:ProductDetail|null=null;
 if(kind==='home')home=JSON.parse(await readCatalog({data:{kind:'home'}})) as HomeData|null;
 if(kind==='shop'){const page=Math.max(1,Number(search['page'])||1);result=JSON.parse(await readCatalog({data:{kind:'products',query:{...search,limit:12,offset:(page-1)*12}}})) as CatalogPage|null;}
 if(kind==='product')product=JSON.parse(await readCatalog({data:{kind:'product',slug}})) as ProductDetail|null;
 return {config:config as StoreConfig|null,categories:categories as Category[],home,result,product};
 }});}
export function pageHead(title:string,description:string,image?:string){return {meta:[{title:`${title} — Marj Alhamam Dairy`},{name:'description',content:description},{property:'og:title',content:`${title} — Marj Alhamam Dairy`},{property:'og:description',content:description},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'},...(image?[{property:'og:image',content:image},{name:'twitter:image',content:image}]:[])]};}
