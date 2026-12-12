-- =====================================================================
-- 0900 config — Marj Alhamam Dairy business configuration
-- Adapted from template 06_config.sql.
--
-- Mandatory corrections applied here:
--   • preset := 'store'   (was 'restaurant')
--   • one canonical lifecycle: new → confirmed → packed → shipped → delivered (+ cancelled, returned).
--     out_for_delivery / completed no longer exist anywhere; delivery settings point to shipped/delivered.
--   • currency JOD with 3 decimals, timezone Asia/Amman, country code 962.
--   • template defaults are NOT treated as business facts. Unconfirmed values are safe and neutral:
--       tax rate 0 (confirmed=false) · no opening hours (store treated as open) · contact details empty ·
--       delivery fee 0 / minimum 0 until zones are configured · pickup disabled until confirmed.
--     The dashboard's launch checklist (internal.setup_checklist) lists every one of them.
-- Re-running never overwrites existing settings (on conflict do nothing).
-- =====================================================================

insert into public.store_settings (key, value, is_public) values
  ('brand', '{
     "name_en": "Marj Alhamam Dairy",
     "name_ar": "ألبان مرج الحمام",
     "since": 1987,
     "tagline_en": "A dairy name since 1987",
     "tagline_ar": "اسمٌ في الألبان منذ 1987",
     "schema_type": "Store",
     "logo_path": "/brand/logo.webp",
     "colors": {"primary": "#005C28", "accent": "#C9963F"}
   }', true),

  ('contact', '{"phone": null, "whatsapp": null, "email": null, "address_en": null, "address_ar": null, "map_url": null}', true),
  ('social', '{"instagram": null, "facebook": null, "tiktok": null, "x": null}', true),
  ('phone', '{"country_code": "962", "trunk_prefix": "0"}', true),

  -- Opening hours not confirmed yet: no "days" → always open, enforce_hours stays off.
  -- Format once confirmed: {"days": {"sat": {"open": "08:00", "close": "22:00"}, "fri": {"closed": true}, ...}}
  ('hours', '{"timezone": "Asia/Amman"}', true),

  ('currency', '{"code": "JOD", "decimals": 3, "symbol_en": "JD", "symbol_ar": "د.أ"}', true),

  -- Tax rules for these products are not confirmed: rate 0 until the business sets it.
  ('tax', '{"rate": 0, "inclusive": true, "apply_to_fee": false, "confirmed": false}', true),

  -- Only cash on delivery is operational. Online payment requires a real gateway integration.
  ('payment', '{"cash_enabled": true, "online_enabled": false, "provider": null, "cash_paid_on_delivery": true}', true),

  ('orders', '{
     "accepting": true,
     "enforce_hours": false,
     "prep_minutes": null,
     "paused_message_en": "We are not taking orders right now. Please check back soon.",
     "paused_message_ar": "استقبال الطلبات متوقف مؤقتًا. يرجى العودة قريبًا.",
     "reference_prefix": "MAD",
     "max_items": 40, "max_quantity": 50,
     "schedule_min_minutes": 60, "schedule_max_days": 7,
     "status_on_paid": "confirmed"
   }', true),

  -- Brand story copy: deliberately limited to supplied facts (name, since 1987). confirmed=false until approved.
  ('story', '{
     "confirmed": false,
     "title_en": "A name that has been on the table since 1987",
     "title_ar": "اسمٌ حاضر على المائدة منذ 1987",
     "body_en": "Marj Alhamam Dairy has carried its name since 1987. This store brings our dairy closer to you: order online, we prepare your order with care and bring it to your door.",
     "body_ar": "تحمل ألبان مرج الحمام اسمها منذ عام 1987. هذا المتجر يقرّب منتجاتنا إليك: اطلب أونلاين، ونحضّر طلبك بعناية ونوصله إلى باب بيتك."
   }', true),

  ('announcements', '[
     {"id": "cod", "active": true, "text_en": "Order online · Cash on delivery", "text_ar": "اطلب أونلاين · الدفع عند الاستلام", "href": "/shop"},
     {"id": "since", "active": true, "text_en": "Marj Alhamam Dairy — since 1987", "text_ar": "ألبان مرج الحمام — منذ 1987", "href": "/about"}
   ]', true),

  ('seo', '{
     "title_en": "Marj Alhamam Dairy — Order dairy online",
     "title_ar": "ألبان مرج الحمام — اطلب منتجات الألبان أونلاين",
     "description_en": "Shop Marj Alhamam Dairy online. A dairy name since 1987 — order and pay cash on delivery.",
     "description_ar": "تسوّق منتجات ألبان مرج الحمام أونلاين. اسمٌ في الألبان منذ 1987 — اطلب وادفع عند الاستلام."
   }', true),

  ('locale', '{"default": "ar"}', true),

  -- Canonical lifecycle keys used by delivery operations (no more out_for_delivery / completed).
  ('delivery', '{"require_zone": true, "status_on_dispatch": "shipped", "status_on_delivered": "delivered"}', false),

  ('returns', '{"prefix": "RET", "returnable_statuses": ["shipped", "delivered"], "status_on_full_return": "returned"}', false),

  ('inventory', '{"expiry_alert_days": 3}', false),
  ('purchasing', '{"po_prefix": "PO", "receipt_prefix": "GRN", "over_receipt_percent": 5}', false),

  -- Rate limits. IPs are supplied by the application server (real visitor IPs).
  -- Tracking counts FAILED lookups only.
  ('rate_limits', '{
     "track_window_minutes": 15,
     "track_per_reference": 8,
     "track_per_ip": 40,
     "orders_per_phone_hour": 8,
     "orders_per_ip_hour": 20
   }', false),

  ('retention', '{
     "payment_payload_days": 90,
     "audit_log_days": 730,
     "unsubscribed_newsletter_days": 30,
     "anonymize_inactive_customers_days": null,
     "rate_limits_hours": 24
   }', false)
on conflict (key) do nothing;

-- =====================================================================
-- Order types and statuses — preset "store" (was "restaurant")
-- =====================================================================
do $$
declare
  preset text := 'store';
begin
  if exists (select 1 from public.order_statuses) then
    raise notice 'Statuses already exist, nothing changed.';
    return;
  end if;

  if preset = 'store' then
    -- Delivery fee / minimum are 0 until confirmed; real values come from delivery zones.
    insert into public.order_types (key, name_en, name_ar, needs_address, fee, min_order, allows_schedule, requires_schedule, is_enabled, sort_order) values
      ('delivery', 'Home delivery', 'توصيل للمنزل',  true,  0, 0, false, false, true,  1),
      ('pickup',   'Store pickup',  'استلام من المحل', false, 0, 0, false, false, false, 2);

    insert into public.order_statuses (key, name_en, name_ar, sort_order, is_initial, is_final, is_cancelled, set_by_system) values
      ('new',       'New',       'جديد',         1, true,  false, false, false),
      ('confirmed', 'Confirmed', 'مؤكد',         2, false, false, false, false),
      ('packed',    'Packed',    'تم التجهيز',   3, false, false, false, false),
      ('shipped',   'Shipped',   'في الطريق',    4, false, false, false, false),
      ('delivered', 'Delivered', 'تم التسليم',   5, false, true,  false, false),
      ('returned',  'Returned',  'مرتجع',        6, false, true,  false, true),
      ('cancelled', 'Cancelled', 'ملغي',         7, false, true,  true,  false);

    -- Forward only. Cancellation is possible until shipped; after that it is a return
    -- (process_return), which also moves shipped/delivered orders to "returned" when complete.
    insert into public.order_status_transitions (from_status, to_status) values
      ('new', 'confirmed'), ('new', 'cancelled'),
      ('confirmed', 'packed'), ('confirmed', 'cancelled'),
      ('packed', 'shipped'), ('packed', 'cancelled'),
      ('shipped', 'delivered'), ('shipped', 'returned'),
      ('delivered', 'returned');
  else
    raise exception 'unknown preset: %', preset;
  end if;
end $$;

-- =====================================================================
-- First admin (no passwords in this file):
-- 1. Create the user: Supabase dashboard → Authentication → Users → Add user
--    (or: node scripts/create-admin.mjs you@example.com 'StrongPassword' — uses the service role key)
-- 2. Run once:  insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'you@example.com';
-- Other team members: 'staff' or 'warehouse' (or invite them from Dashboard → Settings → Team).
-- =====================================================================
