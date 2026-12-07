-- Shop's own product photos (owner's zip, 2026-12-07), uploaded to media/products/585a86b4d7c7f342121b/
-- Replaces the generic stock photos. Run once the files are in storage.
begin;
update public.products p set image_path = v.path
from (values
  ('abu-al-walad-cheese-triangles', 'products/585a86b4d7c7f342121b/abu-al-walad-cheese-triangles.jpg'),
  ('al-baron-sardines-hot', 'products/585a86b4d7c7f342121b/al-baron-sardines-hot.jpg'),
  ('al-chef-sardines-hot', 'products/585a86b4d7c7f342121b/al-chef-sardines-hot.jpg'),
  ('al-ghazal-flour', 'products/585a86b4d7c7f342121b/al-ghazal-flour.jpg'),
  ('al-hayat-tomato-ketchup', 'products/585a86b4d7c7f342121b/al-hayat-tomato-ketchup.jpg'),
  ('al-omra-salt', 'products/585a86b4d7c7f342121b/al-omra-salt.jpg'),
  ('al-samman-arabic-coffee', 'products/585a86b4d7c7f342121b/al-samman-arabic-coffee.jpg'),
  ('al-samman-gulf-coffee', 'products/585a86b4d7c7f342121b/al-samman-gulf-coffee.jpg'),
  ('al-sorour-chocolate-spread', 'products/585a86b4d7c7f342121b/al-sorour-chocolate-spread.jpg'),
  ('al-sorour-halawa', 'products/585a86b4d7c7f342121b/al-sorour-halawa.jpg'),
  ('al-tara-oil', 'products/585a86b4d7c7f342121b/al-tara-oil.jpg'),
  ('al-usra-sugar', 'products/585a86b4d7c7f342121b/al-usra-sugar.jpg'),
  ('alghazaleen-tea', 'products/585a86b4d7c7f342121b/alghazaleen-tea.jpg'),
  ('almonds', 'products/585a86b4d7c7f342121b/almonds.jpg'),
  ('anjar-pomegranate-molasses', 'products/585a86b4d7c7f342121b/anjar-pomegranate-molasses.jpg'),
  ('baladi-ghee-uqiyya', 'products/585a86b4d7c7f342121b/baladi-ghee-uqiyya.jpg'),
  ('baladi-sheep-ghee', 'products/585a86b4d7c7f342121b/baladi-sheep-ghee.jpg'),
  ('bianca-terra-spreadable-cheese', 'products/585a86b4d7c7f342121b/bianca-terra-spreadable-cheese.jpg'),
  ('black-lentils', 'products/585a86b4d7c7f342121b/black-lentils.jpg'),
  ('bonanza-mixed-juice', 'products/585a86b4d7c7f342121b/bonanza-mixed-juice.jpg'),
  ('cheese-akkawi', 'products/585a86b4d7c7f342121b/cheese-akkawi.jpg'),
  ('cheese-areesh', 'products/585a86b4d7c7f342121b/cheese-areesh.jpg'),
  ('cheese-halloumi', 'products/585a86b4d7c7f342121b/cheese-halloumi.jpg'),
  ('cheese-halloumi-pack', 'products/585a86b4d7c7f342121b/cheese-halloumi-pack.jpg'),
  ('cheese-mahlab', 'products/585a86b4d7c7f342121b/cheese-mahlab.jpg'),
  ('cheese-mastic', 'products/585a86b4d7c7f342121b/cheese-mastic.jpg'),
  ('cheese-nabulsi', 'products/585a86b4d7c7f342121b/cheese-nabulsi.jpg'),
  ('cheese-nabulsi-tin', 'products/585a86b4d7c7f342121b/cheese-nabulsi-tin.jpg'),
  ('cheese-nigella', 'products/585a86b4d7c7f342121b/cheese-nigella.jpg'),
  ('cheese-pasteurized', 'products/585a86b4d7c7f342121b/cheese-pasteurized.jpg'),
  ('cheese-pasteurized-pack', 'products/585a86b4d7c7f342121b/cheese-pasteurized-pack.jpg'),
  ('cheese-shallal', 'products/585a86b4d7c7f342121b/cheese-shallal.jpg'),
  ('chicken-stock-powder-bait-al-maqdis', 'products/585a86b4d7c7f342121b/chicken-stock-powder-bait-al-maqdis.jpg'),
  ('chicken-stock-powder-chiquito', 'products/585a86b4d7c7f342121b/chicken-stock-powder-chiquito.jpg'),
  ('coarse-bulgur', 'products/585a86b4d7c7f342121b/coarse-bulgur.jpg'),
  ('coarse-freekeh', 'products/585a86b4d7c7f342121b/coarse-freekeh.jpg'),
  ('daqqa-zaatar', 'products/585a86b4d7c7f342121b/daqqa-zaatar.jpg'),
  ('domty-white-feta', 'products/585a86b4d7c7f342121b/domty-white-feta.jpg'),
  ('emirates-gardens-cheese', 'products/585a86b4d7c7f342121b/emirates-gardens-cheese.jpg'),
  ('emirates-gardens-sliced-mushrooms', 'products/585a86b4d7c7f342121b/emirates-gardens-sliced-mushrooms.jpg'),
  ('emirates-gardens-sweet-corn', 'products/585a86b4d7c7f342121b/emirates-gardens-sweet-corn.jpg'),
  ('emirates-gardens-tuna-chunks', 'products/585a86b4d7c7f342121b/emirates-gardens-tuna-chunks.jpg'),
  ('fine-bulgur', 'products/585a86b4d7c7f342121b/fine-bulgur.jpg'),
  ('fine-freekeh', 'products/585a86b4d7c7f342121b/fine-freekeh.jpg'),
  ('green-hills-tomato-sauce', 'products/585a86b4d7c7f342121b/green-hills-tomato-sauce.jpg'),
  ('hadramout-oil', 'products/585a86b4d7c7f342121b/hadramout-oil.jpg'),
  ('halawa', 'products/585a86b4d7c7f342121b/halawa.jpg'),
  ('ibn-azhar-chamomile-tea', 'products/585a86b4d7c7f342121b/ibn-azhar-chamomile-tea.jpg'),
  ('ibn-azhar-ginger-honey-tea', 'products/585a86b4d7c7f342121b/ibn-azhar-ginger-honey-tea.jpg'),
  ('indomie', 'products/585a86b4d7c7f342121b/indomie.jpg'),
  ('jalapeno', 'products/585a86b4d7c7f342121b/jalapeno.jpg'),
  ('jameed-baladi', 'products/585a86b4d7c7f342121b/jameed-baladi.jpg'),
  ('jameed-liquid', 'products/585a86b4d7c7f342121b/jameed-liquid.jpg'),
  ('jameedco-jameed-cube', 'products/585a86b4d7c7f342121b/jameedco-jameed-cube.jpg'),
  ('karam-zamzam-hummus-tahini', 'products/585a86b4d7c7f342121b/karam-zamzam-hummus-tahini.jpg'),
  ('laban-anaaj', 'products/585a86b4d7c7f342121b/laban-anaaj.jpg'),
  ('laban-cup', 'products/585a86b4d7c7f342121b/laban-cup.jpg'),
  ('laban-marj-alhamam', 'products/585a86b4d7c7f342121b/laban-marj-alhamam.jpg'),
  ('labneh-balls-oil', 'products/585a86b4d7c7f342121b/labneh-balls-oil.jpg'),
  ('labneh-firm-sheep', 'products/585a86b4d7c7f342121b/labneh-firm-sheep.jpg'),
  ('labneh-jarshiyeh-cow', 'products/585a86b4d7c7f342121b/labneh-jarshiyeh-cow.jpg'),
  ('labneh-soft', 'products/585a86b4d7c7f342121b/labneh-soft.jpg'),
  ('lisa-oil', 'products/585a86b4d7c7f342121b/lisa-oil.jpg'),
  ('maggi-stock-cube', 'products/585a86b4d7c7f342121b/maggi-stock-cube.jpg'),
  ('makdous', 'products/585a86b4d7c7f342121b/makdous.jpg'),
  ('malouki-zaatar', 'products/585a86b4d7c7f342121b/malouki-zaatar.jpg'),
  ('maya-tomato-paste', 'products/585a86b4d7c7f342121b/maya-tomato-paste.jpg'),
  ('olive-salad', 'products/585a86b4d7c7f342121b/olive-salad.jpg'),
  ('olives-black-greek', 'products/585a86b4d7c7f342121b/olives-black-greek.jpg'),
  ('olives-black-sliced', 'products/585a86b4d7c7f342121b/olives-black-sliced.jpg'),
  ('olives-nabali-green', 'products/585a86b4d7c7f342121b/olives-nabali-green.jpg'),
  ('olives-nasouhi', 'products/585a86b4d7c7f342121b/olives-nasouhi.jpg'),
  ('olives-sciliano', 'products/585a86b4d7c7f342121b/olives-sciliano.jpg'),
  ('olives-spanish', 'products/585a86b4d7c7f342121b/olives-spanish.jpg'),
  ('olives-stuffed-carrot', 'products/585a86b4d7c7f342121b/olives-stuffed-carrot.jpg'),
  ('olives-turkish', 'products/585a86b4d7c7f342121b/olives-turkish.jpg'),
  ('pakmaya-yeast', 'products/585a86b4d7c7f342121b/pakmaya-yeast.jpg'),
  ('panda-cheddar', 'products/585a86b4d7c7f342121b/panda-cheddar.jpg'),
  ('panda-qashta', 'products/585a86b4d7c7f342121b/panda-qashta.jpg'),
  ('pepper-salad', 'products/585a86b4d7c7f342121b/pepper-salad.jpg'),
  ('pepsi-joy', 'products/585a86b4d7c7f342121b/pepsi-joy.jpg'),
  ('pickle-jar', 'products/585a86b4d7c7f342121b/pickle-jar.jpg'),
  ('pickles', 'products/585a86b4d7c7f342121b/pickles.jpg'),
  ('pop-mie', 'products/585a86b4d7c7f342121b/pop-mie.jpg'),
  ('popcorn-kernels', 'products/585a86b4d7c7f342121b/popcorn-kernels.jpg'),
  ('red-lentils', 'products/585a86b4d7c7f342121b/red-lentils.jpg'),
  ('ritaj-sardines-hot-chili', 'products/585a86b4d7c7f342121b/ritaj-sardines-hot-chili.jpg'),
  ('sas-almonds', 'products/585a86b4d7c7f342121b/sas-almonds.jpg'),
  ('shatta-hot', 'products/585a86b4d7c7f342121b/shatta-hot.jpg'),
  ('siniora-al-quds', 'products/585a86b4d7c7f342121b/siniora-al-quds.jpg'),
  ('sumac', 'products/585a86b4d7c7f342121b/sumac.jpg'),
  ('tahini-halawa-loose', 'products/585a86b4d7c7f342121b/tahini-halawa-loose.jpg'),
  ('tasty-baking-powder', 'products/585a86b4d7c7f342121b/tasty-baking-powder.jpg'),
  ('tasty-vanilla-powder', 'products/585a86b4d7c7f342121b/tasty-vanilla-powder.jpg'),
  ('unium-chicken-luncheon', 'products/585a86b4d7c7f342121b/unium-chicken-luncheon.jpg'),
  ('vegetable-ghee', 'products/585a86b4d7c7f342121b/vegetable-ghee.jpg'),
  ('west-bank-zaatar', 'products/585a86b4d7c7f342121b/west-bank-zaatar.jpg'),
  ('white-beans', 'products/585a86b4d7c7f342121b/white-beans.jpg'),
  ('whole-chickpeas', 'products/585a86b4d7c7f342121b/whole-chickpeas.jpg'),
  ('yamama-pomegranate-molasses', 'products/585a86b4d7c7f342121b/yamama-pomegranate-molasses.jpg')
) v(slug, path) where p.slug = v.slug;

-- The default variant shows the product's (new) photo; other variants keep the owner's earlier
-- per-variant photos (Indomie flavours, 800 g luncheon, Mirinda / 7UP) but drop generic stock ones.
update public.product_variants pv set image_path = null
from public.products p
where pv.product_id = p.id and p.slug in ('abu-al-walad-cheese-triangles', 'al-baron-sardines-hot', 'al-chef-sardines-hot', 'al-ghazal-flour', 'al-hayat-tomato-ketchup', 'al-omra-salt', 'al-samman-arabic-coffee', 'al-samman-gulf-coffee', 'al-sorour-chocolate-spread', 'al-sorour-halawa', 'al-tara-oil', 'al-usra-sugar', 'alghazaleen-tea', 'almonds', 'anjar-pomegranate-molasses', 'baladi-ghee-uqiyya', 'baladi-sheep-ghee', 'bianca-terra-spreadable-cheese', 'black-lentils', 'bonanza-mixed-juice', 'cheese-akkawi', 'cheese-areesh', 'cheese-halloumi', 'cheese-halloumi-pack', 'cheese-mahlab', 'cheese-mastic', 'cheese-nabulsi', 'cheese-nabulsi-tin', 'cheese-nigella', 'cheese-pasteurized', 'cheese-pasteurized-pack', 'cheese-shallal', 'chicken-stock-powder-bait-al-maqdis', 'chicken-stock-powder-chiquito', 'coarse-bulgur', 'coarse-freekeh', 'daqqa-zaatar', 'domty-white-feta', 'emirates-gardens-cheese', 'emirates-gardens-sliced-mushrooms', 'emirates-gardens-sweet-corn', 'emirates-gardens-tuna-chunks', 'fine-bulgur', 'fine-freekeh', 'green-hills-tomato-sauce', 'hadramout-oil', 'halawa', 'ibn-azhar-chamomile-tea', 'ibn-azhar-ginger-honey-tea', 'indomie', 'jalapeno', 'jameed-baladi', 'jameed-liquid', 'jameedco-jameed-cube', 'karam-zamzam-hummus-tahini', 'laban-anaaj', 'laban-cup', 'laban-marj-alhamam', 'labneh-balls-oil', 'labneh-firm-sheep', 'labneh-jarshiyeh-cow', 'labneh-soft', 'lisa-oil', 'maggi-stock-cube', 'makdous', 'malouki-zaatar', 'maya-tomato-paste', 'olive-salad', 'olives-black-greek', 'olives-black-sliced', 'olives-nabali-green', 'olives-nasouhi', 'olives-sciliano', 'olives-spanish', 'olives-stuffed-carrot', 'olives-turkish', 'pakmaya-yeast', 'panda-cheddar', 'panda-qashta', 'pepper-salad', 'pepsi-joy', 'pickle-jar', 'pickles', 'pop-mie', 'popcorn-kernels', 'red-lentils', 'ritaj-sardines-hot-chili', 'sas-almonds', 'shatta-hot', 'siniora-al-quds', 'sumac', 'tahini-halawa-loose', 'tasty-baking-powder', 'tasty-vanilla-powder', 'unium-chicken-luncheon', 'vegetable-ghee', 'west-bank-zaatar', 'white-beans', 'whole-chickpeas', 'yamama-pomegranate-molasses')
  and (pv.is_default or pv.image_path like 'products/c7e1a3d95b2f4e08a61d/%');

-- Karam pasta (hidden until priced): drop the generic stock photos.
update public.products set image_path = null where slug = 'karam-pasta' and image_path like 'products/c7e1a3d95b2f4e08a61d/%';
update public.product_variants pv set image_path = null from public.products p
 where pv.product_id = p.id and p.slug = 'karam-pasta' and pv.image_path like 'products/c7e1a3d95b2f4e08a61d/%';

-- Category cards use one of the shop's photos.
update public.categories c set image_path = v.path
from (values
  ('cheese-dairy', 'products/585a86b4d7c7f342121b/cheese-nabulsi.jpg'),
  ('olives-pickles', 'products/585a86b4d7c7f342121b/olives-nabali-green.jpg'),
  ('oils-ghee', 'products/585a86b4d7c7f342121b/baladi-sheep-ghee.jpg'),
  ('legumes-grains', 'products/585a86b4d7c7f342121b/whole-chickpeas.jpg'),
  ('spices-zaatar', 'products/585a86b4d7c7f342121b/daqqa-zaatar.jpg'),
  ('canned-food', 'products/585a86b4d7c7f342121b/emirates-gardens-tuna-chunks.jpg'),
  ('noodles-soups', 'products/585a86b4d7c7f342121b/indomie.jpg'),
  ('sauces-spreads', 'products/585a86b4d7c7f342121b/green-hills-tomato-sauce.jpg'),
  ('halawa-chocolate', 'products/585a86b4d7c7f342121b/halawa.jpg'),
  ('vinegar-molasses', 'products/585a86b4d7c7f342121b/anjar-pomegranate-molasses.jpg'),
  ('pasta-staples', 'products/585a86b4d7c7f342121b/al-ghazal-flour.jpg'),
  ('coffee-tea', 'products/585a86b4d7c7f342121b/al-samman-arabic-coffee.jpg'),
  ('juices-drinks', 'products/585a86b4d7c7f342121b/pepsi-joy.jpg'),
  ('nuts-more', 'products/585a86b4d7c7f342121b/sas-almonds.jpg')
) v(slug, path) where c.slug = v.slug;
commit;

-- Nothing should still point at the generic stock photos:
select 'product' kind, slug from public.products where image_path like 'products/c7e1a3d95b2f4e08a61d/%'
union all select 'variant', p.slug from public.product_variants pv join public.products p on p.id = pv.product_id where pv.image_path like 'products/c7e1a3d95b2f4e08a61d/%'
union all select 'category', slug from public.categories where image_path like 'products/c7e1a3d95b2f4e08a61d/%';
