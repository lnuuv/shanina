import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { pageHead } from '@/storefront/queries';
export const Route=createFileRoute('/auth/reset')({head:()=>pageHead('Reset password','Choose a new password for your dairy account.'),component:Reset});
function Reset(){const [message,setMessage]=useState('');return <main className="container-x py-20"><h1 className="font-display text-3xl">Choose a new password</h1><form className="mt-6 max-w-md space-y-4" onSubmit={async e=>{e.preventDefault();const password=String(new FormData(e.currentTarget).get('password'));const r=await supabase.auth.updateUser({password});setMessage(r.error?'The password could not be changed. Open a fresh reset link and try again.':'Your password has been updated.');}}><label className="field">New password<input className="input" name="password" type="password" minLength={8} required/></label><Button type="submit">Save password</Button><p role="status">{message}</p></form></main>;}
