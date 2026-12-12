import { supabase } from '@/integrations/supabase/client';
export async function createClient(){return supabase;}
export async function getUser(){return (await supabase.auth.getUser()).data.user;}
