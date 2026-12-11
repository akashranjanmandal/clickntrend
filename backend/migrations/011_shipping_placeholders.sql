-- 011: shipping numbers are now set in Admin → Payments & COD → Shipping.
-- Text saved earlier with the old free-shipping minimum (₹499) becomes the {free_above} placeholder,
-- which the shop fills in from that setting. Idempotent: once replaced there is nothing left to match.

UPDATE site_settings
SET value = jsonb_set(value, '{announcement}', to_jsonb(replace(value->>'announcement', '₹499', '₹{free_above}'))), updated_at = NOW()
WHERE key = 'shop' AND value->>'announcement' LIKE '%₹499%';

UPDATE hero_content
SET highlights = ARRAY(SELECT replace(h, '₹499', '₹{free_above}') FROM unnest(highlights) WITH ORDINALITY AS t(h, n) ORDER BY n)
WHERE EXISTS (SELECT 1 FROM unnest(highlights) AS h WHERE h LIKE '%₹499%');

UPDATE hero_content SET subtitle = replace(subtitle, '₹499', '₹{free_above}') WHERE subtitle LIKE '%₹499%';
