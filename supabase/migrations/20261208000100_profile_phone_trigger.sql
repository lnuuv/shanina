-- Customers could not save a phone on their profile: the phone-normalising trigger ran with the
-- caller's rights and `authenticated` may not execute public.normalize_phone (revoked in
-- 20261204000800_security). Run the trigger with its owner's rights instead; it only rewrites
-- NEW.phone of the row being written.
alter function public.normalize_phone_column() security definer;
revoke all on function public.normalize_phone_column() from public, anon, authenticated;
