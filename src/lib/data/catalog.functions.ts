import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
export const readCatalog=createServerFn({method:'GET'}).inputValidator((input:{kind:'config'|'home'|'categories'|'products'|'product';query?:Record<string,unknown>;slug?:string})=>input).handler(async({data})=>{
 const url=process.env['SUPABASE_URL'];const key=process.env['SUPABASE_PUBLISHABLE_KEY'];if(!url||!key)throw new Error('Store connection unavailable');
 const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const headers=new Headers(init?.headers);if(key.startsWith('sb_')&&headers.get('Authorization')===`Bearer ${key}`)headers.delete('Authorization');headers.set('apikey',key);return fetch(input,{...init,headers})}}});
 const fns={config:'store_config',home:'catalog_home',categories:'catalog_categories',products:'catalog_products',product:'catalog_product'};
 const args=data.kind==='products'?{p:data.query??{}}:data.kind==='product'?{p_slug:data.slug??''}:{};
 const result=await sb.rpc(fns[data.kind],args);if(result.error)throw new Error(result.error.message);return JSON.stringify(result.data);
});
