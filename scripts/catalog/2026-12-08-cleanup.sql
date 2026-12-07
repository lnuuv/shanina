-- Pre-launch cleanup, run once on 2026-12-08 (kept for the record; do not re-run blindly).
-- 1. Every row removed below was first copied to internal.bak_20261208_cleanup (tbl, row jsonb).
-- 2. Demo data removed with the same steps as public.purge_demo_data(), except the demo delivery
--    zones, which stay until the real zones and fees are entered in the admin.
-- 3. QA test order MAD-8EACF14C cancelled (status history records the reason); the QA newsletter
--    address test-qa@example.com removed.
-- Restore example: insert into public.newsletter_subscribers
--   select * from jsonb_populate_record(null::public.newsletter_subscribers,
--     (select row from internal.bak_20261208_cleanup where tbl = 'newsletter_subscribers'));
do $$
begin
  perform set_config('app.allow_purge', 'on', true);
  delete from public.inventory_transactions t using public.inventory i, public.products p
   where t.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.inventory_transactions where order_id in (select id from public.orders where is_demo);
  delete from public.order_return_items where return_id in (select r.id from public.order_returns r join public.orders o on o.id = r.order_id where o.is_demo);
  delete from public.order_returns where order_id in (select id from public.orders where is_demo);
  delete from public.refunds where order_id in (select id from public.orders where is_demo);
  delete from public.order_status_history where order_id in (select id from public.orders where is_demo);
  delete from public.orders where is_demo;
  delete from public.customers c where c.is_demo and not exists (select 1 from public.orders o where o.customer_id = c.id);
  delete from public.purchase_receipt_items ri using public.inventory i, public.products p
   where ri.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.purchase_receipts r
   where r.id in (select (row->>'id')::uuid from internal.bak_20261208_cleanup where tbl = 'purchase_receipts')
     and not exists (select 1 from public.purchase_receipt_items ri where ri.receipt_id = r.id);
  delete from public.purchase_orders po where exists (select 1 from public.purchase_order_items i join public.inventory inv on inv.id = i.inventory_id
                                                       join public.products p on p.id = inv.product_id where i.purchase_order_id = po.id and p.is_demo);
  delete from public.inventory_batches b using public.inventory i, public.products p where b.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.products where is_demo;
  delete from public.categories c where c.is_demo and not exists (select 1 from public.products p where p.category_id = c.id);
  delete from public.suppliers s where s.is_demo and not exists (select 1 from public.purchase_receipts r where r.supplier_id = s.id)
                                  and not exists (select 1 from public.purchase_orders po where po.supplier_id = s.id);
  delete from public.discount_codes where code like 'DEMO%' and not exists (select 1 from public.orders o where o.discount_code_id = discount_codes.id);
  delete from public.newsletter_subscribers where email = 'test-qa@example.com';
  perform set_config('app.allow_purge', 'off', true);

  perform set_config('app.status_note', 'طلب تجريبي من فحص الموقع — لا يُجهّز', true);
  update public.orders set status = 'cancelled', cancel_reason = 'طلب تجريبي من فحص الموقع — لا يُجهّز'
   where reference = 'MAD-8EACF14C' and status <> 'cancelled';
  perform set_config('app.status_note', '', true);
end $$;
