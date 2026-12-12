import { readCatalog } from './catalog.functions';
const read=async(data)=>JSON.parse(await readCatalog({data}));
export const EMPTY_CONFIG={settings:{},order_types:[],zones:[],open_now:true};
export const getStoreConfig=()=>read({kind:'config'});
export const getHome=()=>read({kind:'home'});
export const getCategories=()=>read({kind:'categories'});
export const getProducts=(query)=>read({kind:'products',query});
export const getProduct=(slug)=>read({kind:'product',slug});
