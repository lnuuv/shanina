-- Company map location shown in "About us". Stored in the existing `contact` setting (edited in
-- Admin → Settings → Contact): map_url, map_name, map_lat, map_lng, address_en, address_ar.
-- Seeds the values only where the business has not entered its own; never overwrites saved data.
update public.store_settings
   set value = value
     || case when nullif(btrim(coalesce(value ->> 'map_url', '')), '') is null
             then jsonb_build_object('map_url', 'https://maps.app.goo.gl/WdHwRDGYVAdhZ8GN7') else '{}'::jsonb end
     || case when nullif(btrim(coalesce(value ->> 'map_name', '')), '') is null
             then jsonb_build_object('map_name', 'Marj Al-Hamam Dairy') else '{}'::jsonb end
     || case when value ->> 'map_lat' is null or value ->> 'map_lng' is null
             then jsonb_build_object('map_lat', 31.9752645, 'map_lng', 35.9507701) else '{}'::jsonb end
     || case when nullif(btrim(coalesce(value ->> 'address_en', '')), '') is null
             then jsonb_build_object('address_en', 'Al-Simmah Bin Abdullah Street, Raghdan, Marka, Amman, Jordan') else '{}'::jsonb end
     || case when nullif(btrim(coalesce(value ->> 'address_ar', '')), '') is null
             then jsonb_build_object('address_ar', 'شارع السماح بن عبد الله، رغدان، ماركا، عمّان، الأردن') else '{}'::jsonb end
 where key = 'contact';
