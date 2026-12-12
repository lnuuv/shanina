import assets from '@/assets/brand-assets.json';
export const SUPABASE_URL = import.meta.env['VITE_SUPABASE_URL'] || '';
export const SUPABASE_ANON_KEY = import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || '';
export const SITE_URL = 'https://id-preview--a7a4f6a0-097a-4c43-83e1-0b7f4c23af03.lovable.app';
export function isSupabaseConfigured(){return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);}
export function mediaUrl(path:string|null|undefined):string|null {if(!path)return null;const mapped=(assets as Record<string,string>)[path];if(mapped)return mapped;if(/^https?:\/\//.test(path)||path.startsWith('/'))return path;return `${SUPABASE_URL}/storage/v1/object/public/media/${path.replace(/^\/+/, '')}`;}
export function realtimeEnabled(){return false;}
