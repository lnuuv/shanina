import { supabase } from '@/integrations/supabase/client';
import { dbErrorKey } from '@/lib/request';
export class RpcError extends Error{constructor(key){super(key);this.key=key;}}
export async function rpc(fn,args){const {data,error}=await supabase.rpc(fn,args);if(error)throw new RpcError(dbErrorKey(error));return data;}
export async function rpcOrNull(fn,args){try{return await rpc(fn,args)}catch{return null}}
