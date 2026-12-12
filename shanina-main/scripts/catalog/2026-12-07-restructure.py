"""Catalog restructure for Marj Al Hamam (2026-12-07).

Generates idempotent SQL: categories, renames, prices, sell-by-weight flags, variants (with
per-variant photos) and the full dairy / olives lists from the shop's price sheets (JD per kilo).
Image paths are storage paths in the `media` bucket; NEW is the folder of this batch's uploads.
Category cards reuse a product photo of the category.
Run:  python3 scripts/catalog/2026-12-07-restructure.py > /tmp/catalog.sql
"""
import json
import sys

# Applied on 2026-12-07. Its stock photos were then replaced by the shop's own photos
# (2026-12-07-shop-photos.sql); running it again would put the stock photos back.
if '--force' not in sys.argv:
    sys.exit('already applied; see the note above (pass --force to print the SQL anyway)')

OLD = 'products/795beff24a7d9c9060cb3976/'          # photos imported from the owner's zip
NEW = 'products/c7e1a3d95b2f4e08a61d/'              # photos added in this batch


# Photos actually uploaded in this batch (free-licensed, logo-free; see docs/IMAGE_CREDITS.md).
# A name not in this set has no photo yet: a new product gets none, an existing one keeps its own.
UPLOADED = {
    'almonds',
    'almonds-quartered',
    'cheese-halloumi',
    'cheese-halloumi-2',
    'cheese-white',
    'cheese-white-2',
    'coffee-gulf',
    'coffee-samman',
    'cooking-oil',
    'flour',
    'freekeh-coarse',
    'freekeh-fine',
    'ghee-baladi',
    'ghee-uqiyya',
    'ghee-vegetable',
    'halawa-chocolate',
    'halawa-loose',
    'halawa-plain',
    'halawa-tahini',
    'makdous',
    'olives-green',
    'olives-green-2',
    'olives-green-3',
    'pasta-elbow',
    'pasta-fusilli',
    'pasta-penne',
    'pomegranate-molasses',
    'pop-mie',
    'popcorn',
    'sardines',
    'sardines-2',
    'tomato-paste',
    'tomato-sauce',
    'tuna',
    'zaatar-dafeh',
    'zaatar-daqqa',
    'zaatar-malouki',
}


def new(name): return NEW + name + '.jpg' if name in UPLOADED else None
def old(name): return OLD + name + '.jpg'


W = {'sell_by_weight': True, 'size_ar': 'بالكيلو', 'size_en': 'per kg'}   # loose goods: price per kilo

# ---------------------------------------------------------------- categories
# slug, name_ar, name_en, description_ar, description_en, sort, image
CATEGORIES = [
    ('cheese-dairy', 'الأجبان والألبان', 'Cheese & dairy', 'لبنة وأجبان بلدية ولبن رايب طازج — بالوزن أو بالعبوة.', 'Labneh, local cheeses and fresh laban — by weight or by the pack.', 1, new('cheese-white')),
    ('olives-pickles', 'الزيتون والمخللات', 'Olives & pickles', 'زيتون بأنواعه ومخللات ومقدوس — بالوزن.', 'Olives, pickles and makdous — by weight.', 2, new('olives-green')),
    ('oils-ghee', 'الزيوت والسمن', 'Oils & ghee', 'زيوت الطبخ والسمن البلدي والنباتي.', 'Cooking oils, local and vegetable ghee.', 3, new('ghee-baladi')),
    ('legumes-grains', 'البقوليات والحبوب', 'Legumes & grains', 'حمص وفاصوليا وعدس وبرغل وفريكة — فرط بالوزن.', 'Chickpeas, beans, lentils, bulgur and freekeh — loose, by weight.', 4, old('whole-chickpeas')),
    ('spices-zaatar', 'البهارات والزعتر', 'Spices & za’atar', 'سماق وزعتر بأنواعه — فرط بالوزن.', 'Sumac and za’atar blends — loose, by weight.', 5, new('zaatar-daqqa')),
    ('canned-food', 'المعلبات', 'Canned food', 'تونة وسردين ولانشون وخضار معلبة.', 'Tuna, sardines, luncheon and canned vegetables.', 6, new('tuna')),
    ('noodles-soups', 'الإندومي والشوربة والمرقة', 'Noodles & stock', 'إندومي وبوب مي ومرقة الدجاج.', 'Indomie, Pop Mie and chicken stock.', 7, old('indomie-green')),
    ('sauces-spreads', 'الصلصات والكاتشب', 'Sauces & ketchup', 'صلصة ومعجون الطماطم والكاتشب.', 'Tomato sauce, paste and ketchup.', 8, new('tomato-sauce')),
    ('halawa-chocolate', 'الحلاوة والشوكولاتة', 'Halawa & chocolate', 'حلاوة طحينية بالوزن أو بالعبوة وشوكولاتة للدهن.', 'Tahini halawa by weight or packed, and chocolate spread.', 9, new('halawa-loose')),
    ('vinegar-molasses', 'الخل ودبس الرمان', 'Vinegar & molasses', 'دبس الرمان والخل.', 'Pomegranate molasses and vinegar.', 10, new('pomegranate-molasses')),
    ('pasta-staples', 'المعكرونة والمواد الأساسية', 'Pasta & staples', 'معكرونة وشعيرية وطحين وسكر وملح.', 'Pasta, vermicelli, flour, sugar and salt.', 11, new('pasta-penne')),
    ('coffee-tea', 'القهوة والشاي', 'Coffee & tea', 'قهوة وشاي ومستلزمات الخَبز.', 'Coffee, tea and baking basics.', 12, new('coffee-gulf')),
    ('juices-drinks', 'العصائر والمشروبات', 'Juices & drinks', 'مشروبات غازية وعصائر.', 'Soft drinks and juices.', 13, old('pepsi')),
    ('nuts-more', 'المكسرات', 'Nuts', 'لوز فرط بالوزن.', 'Loose almonds, by weight.', 14, new('almonds')),
]
RETIRED_CATEGORIES = ['bulk-by-kilo']   # "meats & by-the-kilo": the shop sells no meat

# ---------------------------------------------------------------- products
# Each entry: slug (target), optional rename_from, category, names, price, attrs, image, variants...
# variants: list of (name_ar, name_en, price_delta, image or None); the first is the default.
P = []
def prod(slug, cat, name_ar, name_en, price=None, *, rename_from=None, attrs=None, image=None, variants=None,
         active=True, sort=None, desc_ar=None, desc_en=None, clear_gallery=False, drop_attrs=()):
    P.append(dict(slug=slug, cat=cat, name_ar=name_ar, name_en=name_en, price=price, rename_from=rename_from,
                  attrs=attrs or {}, image=image, variants=variants, active=active, sort=sort,
                  desc_ar=desc_ar, desc_en=desc_en, clear_gallery=clear_gallery, drop_attrs=list(drop_attrs)))

# --- Noodles & stock
prod('pop-mie', 'noodles-soups', 'بوب مي (نودلز كوب سريع التحضير)', 'Pop Mie (instant cup noodles)', 0.35, rename_from='domi-pop',
     image=new('pop-mie'), attrs={'size_ar': 'كوب', 'size_en': 'Cup'}, sort=1)
prod('indomie', 'noodles-soups', 'إندومي', 'Indomie noodles', 0.20, image=old('indomie-green'), sort=2,
     attrs={'size_ar': 'حبة أو كيس 5 حبات', 'size_en': 'Single or 5-pack'},
     desc_ar='اختر النكهة (أخضر، أصفر، أبيض) وبالحبة أو الكيس الكامل (5 حبات).',
     desc_en='Pick the flavour (green, yellow, white) and a single pack or the full 5-pack.',
     variants=[('أخضر · كيس 5 حبات', 'Green · 5-pack', 0.75, old('indomie-green')),
               ('أخضر · حبة', 'Green · single', 0, old('indomie-green')),
               ('أصفر · كيس 5 حبات', 'Yellow · 5-pack', 0.75, old('indomie-yellow')),
               ('أصفر · حبة', 'Yellow · single', 0, old('indomie-yellow')),
               ('أبيض · كيس 5 حبات', 'White · 5-pack', 0.80, old('indomie-white')),
               ('أبيض · حبة', 'White · single', 0, old('indomie-white'))])
for s in ('indomie-green', 'indomie-yellow', 'indomie-white'):
    prod(s, 'noodles-soups', None, None, active=False)       # folded into "indomie"
prod('chicken-stock-powder-chiquito', 'noodles-soups', 'مرقة دجاج', 'Chicken stock', sort=4)
prod('chicken-stock-powder-bait-al-maqdis', 'noodles-soups', 'مرقة دجاج بيت المقدس', 'Bait Al Maqdis chicken stock', sort=5)
prod('maggi-stock-cube', 'noodles-soups', 'مكعب ماجي', 'Maggi stock cube', sort=6)

# --- Sauces & ketchup (halawa and chocolate move out)
prod('green-hills-tomato-sauce', 'sauces-spreads', 'صلصة بندورة جرين هيلز', 'Green Hills tomato sauce', image=new('tomato-sauce'), sort=1)
prod('maya-tomato-paste', 'sauces-spreads', 'معجون طماطم مايا', 'Maya tomato paste', image=new('tomato-paste'), sort=2)
prod('al-hayat-tomato-ketchup', 'sauces-spreads', 'كاتشب طماطم الحياة', 'Al Hayat tomato ketchup', sort=3)

# --- Halawa & chocolate
prod('halawa', 'halawa-chocolate', 'حلاوة', 'Halawa', 1.10, rename_from='am-sami-halawa', image=new('halawa-plain'), sort=1,
     attrs={'size_ar': '300 غرام', 'size_en': '300 g'},
     variants=[('سادة', 'Plain', 0, new('halawa-plain')), ('بالشوكولاتة', 'Chocolate', 0, new('halawa-chocolate'))])
prod('al-sorour-halawa', 'halawa-chocolate', 'حلاوة السرور (فرط)', 'Al Sorour halawa (loose)', 4.0, attrs=W, image=new('halawa-loose'), sort=2)
prod('tahini-halawa-loose', 'halawa-chocolate', 'حلاوة طحينية (فرط)', 'Tahini halawa (loose)', 3.0, attrs=W, image=new('halawa-tahini'), sort=3)
prod('al-sorour-chocolate-spread', 'halawa-chocolate', 'شوكولاتة قابلة للدهن', 'Chocolate spread', sort=4,
     desc_ar='شوكولاتة بالبندق قابلة للدهن.', desc_en='Hazelnut chocolate spread.')

# --- Canned food
prod('unium-chicken-luncheon', 'canned-food', 'لانشون دجاج يونيوم', 'Unium chicken luncheon', clear_gallery=True, sort=1,
     variants=[('450 غرام', '450 g', 0, old('unium-chicken-luncheon')), ('800 غرام', '800 g', 0.9, old('unium-chicken-luncheon-800g'))])
prod('siniora-al-quds', 'canned-food', 'سنيورة القدس (فرط)', 'Siniora Al Quds (loose)', 4.0, attrs=W, sort=2,
     variants=[('بدون زيتون', 'Plain', 0, None), ('مع زيتون', 'With olives', 0, None)])
prod('emirates-gardens-tuna-chunks', 'canned-food', 'تونة حدائق الأهرام (قطع بالزيت النباتي)', 'Al Ahram Gardens tuna chunks in vegetable oil',
     image=new('tuna'), sort=3)
prod('al-baron-sardines-hot', 'canned-food', 'سردين البارون بالزيت النباتي الحار', 'Al Baron sardines in hot vegetable oil', image=new('sardines-2'), sort=4)
prod('al-chef-sardines-hot', 'canned-food', 'سردين الشيف بالزيت النباتي الحار', 'Al Chef sardines in hot vegetable oil', sort=5)
prod('ritaj-sardines-hot-chili', 'canned-food', 'سردين ريتاج بالزيت النباتي والفلفل الحار', 'Ritaj sardines in vegetable oil with hot chili', image=new('sardines'), sort=6)
prod('ghadeer-plain-beef-mortadella', 'canned-food', None, None, active=False)

# --- Vinegar & molasses
prod('anjar-pomegranate-molasses', 'vinegar-molasses', 'دبس رمان عنجر', 'Anjar pomegranate molasses', image=new('pomegranate-molasses'), sort=1)

# --- Oils & ghee
prod('hadramout-oil', 'oils-ghee', 'زيت حضرموت', 'Hadramout oil', sort=1)
prod('lisa-oil', 'oils-ghee', 'زيت ليزا', 'Lisa oil', image=new('cooking-oil'), sort=2)
prod('al-tara-oil', 'oils-ghee', 'زيت الطارة', 'Al Tara oil', sort=3)
prod('vegetable-ghee', 'oils-ghee', 'سمن نباتي', 'Vegetable ghee', 4.0, attrs=W, image=new('ghee-vegetable'), sort=4)
prod('baladi-sheep-ghee', 'oils-ghee', 'سمنة بلدي غنم مرج الحمام', 'Marj Al Hamam local sheep ghee', 10.0, attrs=W, image=new('ghee-baladi'), sort=5)
prod('baladi-ghee-uqiyya', 'oils-ghee', 'سمنة بلدي فرط (أوقية)', 'Local ghee, loose (uqiyya)', 2.5, image=new('ghee-uqiyya'), sort=6,
     attrs={'size_ar': 'أوقية', 'size_en': 'Uqiyya', 'visual': {'form': 'jar', 'tone': 'honey'}})

# --- Legumes & grains (loose)
for slug, ar, en, price, img in [
    ('whole-chickpeas', 'حمص حب', 'Whole chickpeas', 2.0, None),        # current photos are already plain
    ('white-beans', 'فاصوليا بيضاء', 'White beans', 1.35, None),
    ('red-lentils', 'عدس أحمر', 'Red lentils', 1.0, None),
    ('black-lentils', 'عدس أسود', 'Black lentils', 1.25, None),
    ('fine-bulgur', 'برغل ناعم', 'Fine bulgur', 0.8, None),
    ('coarse-bulgur', 'برغل خشن', 'Coarse bulgur', 0.8, None),
    ('fine-freekeh', 'فريكة ناعمة', 'Fine freekeh', 0.85, 'freekeh-fine'),
    ('coarse-freekeh', 'فريكة خشنة (خضراء)', 'Coarse green freekeh', 0.85, 'freekeh-coarse'),
    ('popcorn-kernels', 'ذرة بشار', 'Popcorn kernels', 1.35, 'popcorn'),
]:
    prod(slug, 'legumes-grains', ar, en, price, attrs=W, image=new(img) if img else None)

# --- Spices & za'atar (loose)
for slug, ar, en, price, img in [
    ('sumac', 'سماق', 'Sumac', 10.0, None),
    ('daqqa-zaatar', 'زعتر دقة', 'Za’atar daqqa', 4.0, 'zaatar-daqqa'),
    ('west-bank-zaatar', 'زعتر ضفة', 'West Bank za’atar', 8.0, 'zaatar-dafeh'),
    ('malouki-zaatar', 'زعتر ملوكي', 'Malouki za’atar', 6.0, 'zaatar-malouki'),
]:
    prod(slug, 'spices-zaatar', ar, en, price, attrs=W, image=new(img) if img else None)

# --- Pasta & staples (Karam and Yamama keep is_active=false until their prices are set)
prod('karam-pasta', 'pasta-staples', 'معكرونة كرام', 'Karam pasta', active=False, image=new('pasta-elbow'),
     variants=[('معكوفة', 'Elbows', 0, new('pasta-elbow')), ('طويلة (سباغيتي)', 'Spaghetti', 0, new('pasta-spaghetti')),
               ('قلم (بيني)', 'Penne', 0, new('pasta-penne')), ('حلزون', 'Fusilli', 0, new('pasta-fusilli'))])
prod('al-yamama-vermicelli', 'pasta-staples', 'شعيرية اليمامة', 'Al Yamama vermicelli', active=False)
prod('al-ghazal-flour', 'pasta-staples', 'طحين الغزال', 'Al Ghazal flour', image=new('flour'))
prod('al-omra-salt', 'pasta-staples', 'ملح العمرة', 'Al Omra salt', image=new('salt'))

# --- Coffee & tea
prod('al-samman-gulf-coffee', 'coffee-tea', 'قهوة خليجية السمان', 'Al Samman Gulf coffee', image=new('coffee-gulf'))
prod('al-samman-arabic-coffee', 'coffee-tea', 'قهوة عربية السمان', 'Al Samman Arabic coffee', image=new('coffee-samman'))
prod('alghazaleen-tea', 'coffee-tea', 'شاي الغزالين', 'Alghazaleen tea', clear_gallery=True,
     variants=[('10 أكياس', '10 bags', 0, old('alghazaleen-tea')), ('25 كيس', '25 bags', 0.35, old('alghazaleen-tea'))])

# --- Drinks
prod('pepsi-joy', 'juices-drinks', 'بيبسي جوي (Joy)', 'Pepsi Joy', 0.15, rename_from='joy-juice', image=old('pepsi'),
     desc_ar='اختر: بيبسي، ميراندا أو سفن أب.', desc_en='Choose Pepsi, Mirinda or 7UP.',
     variants=[('بيبسي', 'Pepsi', 0, old('pepsi')), ('ميراندا', 'Mirinda', 0, old('mirinda')), ('سفن أب', '7UP', 0, old('7up'))])

# --- Nuts (loose)
prod('sas-almonds', 'nuts-more', 'لوز', 'Almonds', 2.5, attrs=W, image=new('almonds'), sort=1)
prod('almonds', 'nuts-more', 'لوز أرباع', 'Quartered almonds', 10.0, attrs=W, image=new('almonds-quartered'), sort=2)

# --- Cheese & dairy — the shop's price sheet (JD per kilo unless it is a pack)
LAB, CHE = {'visual': {'form': 'tub', 'tone': 'cream'}}, {'visual': {'form': 'block', 'tone': 'cream'}}
def wa(extra): return {**W, **extra}
dairy = [
    # slug, ar, en, price, by_weight, image, variants, attrs
    ('labneh-soft', 'لبنة طرية', 'Soft labneh', 2.7, True, 'labneh', [('بقر', 'Cow', 0, None), ('غنم', 'Sheep', 1.3, None)], LAB),
    ('labneh-jarshiyeh-cow', 'لبنة جرشية بقر', 'Jarshiyeh cow labneh', 3.5, True, 'labneh-2', None, LAB),
    ('labneh-firm-sheep', 'لبنة جامدة غنم', 'Firm sheep labneh', 6.5, True, 'labneh-firm', None, LAB),
    ('labneh-balls-oil', 'لبنة جامدة مدحبرة بالزيت', 'Labneh balls in oil', 7.0, True, 'labneh-balls', None, LAB),
    ('cheese-akkawi', 'جبنة عكاوي', 'Akkawi cheese', 5.0, True, 'cheese-akkawi', None, CHE),
    ('cheese-nabulsi', 'جبنة مغلية نابلسية', 'Boiled Nabulsi cheese', 4.5, True, 'cheese-nabulsi', [('بقر', 'Cow', 0, None), ('غنم', 'Sheep', 1.0, None)], CHE),
    ('cheese-nabulsi-tin', 'نصية جبنة مغلية نابلسية (4 كيلو)', 'Nabulsi cheese tin (4 kg)', 20.0, False, 'cheese-nabulsi',
     None, {'size_ar': '4 كيلو', 'size_en': '4 kg', 'visual': {'form': 'block', 'tone': 'cream'}}),
    ('cheese-pasteurized', 'جبنة مبسترة', 'Pasteurized white cheese', 4.75, True, 'cheese-white', None, CHE),
    ('cheese-pasteurized-pack', 'جبنة مبسترة مغلفة', 'Pasteurized cheese, packed', 1.25, False, 'cheese-white-2', None,
     {'size_ar': 'عبوة', 'size_en': 'Pack', 'visual': {'form': 'block', 'tone': 'cream'}}),
    ('cheese-halloumi', 'جبنة حلوم', 'Halloumi cheese', 5.5, True, 'cheese-halloumi', None, CHE),
    ('cheese-halloumi-pack', 'جبنة حلوم مغلفة', 'Halloumi, packed', 1.5, False, 'cheese-halloumi-2', None,
     {'size_ar': 'عبوة', 'size_en': 'Pack', 'visual': {'form': 'block', 'tone': 'cream'}}),
    ('cheese-shallal', 'جبنة شلل', 'Shallal (string) cheese', 7.0, True, 'cheese-shallal', None, CHE),
    ('cheese-mastic', 'جبنة بالمستكة', 'Cheese with mastic', 5.0, True, 'cheese-mastic', None, CHE),
    ('cheese-nigella', 'جبنة بالقزحة', 'Cheese with nigella seeds', 5.0, True, 'cheese-nigella', None, CHE),
    ('cheese-mahlab', 'جبنة محلب', 'Mahlab cheese', 6.5, True, 'cheese-mahlab', None, CHE),
    ('cheese-areesh', 'جبنة عريش', 'Areesh cheese', 3.5, True, 'cheese-areesh', None, CHE),
    ('jameed-baladi', 'جميد بلدي مرج الحمام', 'Marj Al Hamam local jameed', 10.0, True, 'jameed', None, {'visual': {'form': 'block', 'tone': 'cream'}}),
    ('jameed-liquid', 'جميد سائل مرج الحمام', 'Marj Al Hamam liquid jameed', 1.5, False, 'jameed-liquid', None,
     {'size_ar': '1 كيلو', 'size_en': '1 kg', 'visual': {'form': 'tub', 'tone': 'cream'}}),
    ('laban-marj-alhamam', 'لبن رايب ألبان مرج الحمام', 'Marj Al Hamam set laban', 1.0, False, 'laban',
     [('1 كيلو', '1 kg', 0, None), ('1.8 كيلو', '1.8 kg', 0.7, None), ('3 كيلو', '3 kg', 1.25, None), ('4 كيلو', '4 kg', 2.5, None)],
     {'visual': {'form': 'tub', 'tone': 'sky'}}),
    ('laban-cup', 'لبن رايب علبة', 'Set laban cup', 0.8, False, 'laban-cup', None, {'size_ar': 'علبة', 'size_en': 'Cup', 'visual': {'form': 'tub', 'tone': 'sky'}}),
    ('laban-anaaj', 'لبن أنعاج', 'Ewe’s milk laban', 2.0, False, 'laban-2', None, {'size_ar': '1 كيلو', 'size_en': '1 kg', 'visual': {'form': 'tub', 'tone': 'sky'}}),
]
for i, (slug, ar, en, price, bw, img, variants, attrs) in enumerate(dairy, 1):
    prod(slug, 'cheese-dairy', ar, en, price, attrs=wa(attrs) if bw else attrs, image=new(img), sort=i,
         variants=[(a, e, d, None) for a, e, d, _ in variants] if variants else None)
for i, s in enumerate(['domty-white-feta', 'abu-al-walad-cheese-triangles', 'panda-cheddar', 'panda-qashta', 'bianca-terra-spreadable-cheese',
                       'emirates-gardens-cheese', 'jameedco-jameed-cube'], len(dairy) + 1):
    prod(s, 'cheese-dairy', None, None, sort=i)

# --- Olives & pickles — price sheet (JD per kilo unless it is a jar)
OL = {'visual': {'form': 'jar', 'tone': 'olive'}}
olives = [
    ('olives-nabali-green', 'زيتون أخضر نبالي', 'Green Nabali olives', 3.0, True, 'olives-green', None),
    ('olives-nasouhi', 'زيتون نصوحي', 'Nasouhi olives', 3.0, True, 'olives-green-2', None),
    ('olives-sciliano', 'زيتون اسكيلانو أخضر', 'Green Sciliano olives', 3.0, True, 'olives-green-3', None),
    ('olives-spanish', 'زيتون إسباني', 'Spanish olives', 4.0, True, 'olives-spanish', None),
    ('olives-black-sliced', 'زيتون أسود مشرّح إسباني', 'Spanish sliced black olives', 4.0, True, 'olives-black-sliced', None),
    ('olives-black-greek', 'زيتون أسود بكوال يوناني', 'Greek black olives', 3.5, True, 'olives-kalamata', None),
    ('olives-turkish', 'زيتون جرجير تركي', 'Turkish olives', 4.0, True, 'olives-black', None),
    ('olives-stuffed-carrot', 'زيتون محشي جزر', 'Olives stuffed with carrot', 4.0, True, 'olives-stuffed', None),
    ('olive-salad', 'سلطة زيتون مشرّح مع جزر', 'Sliced olive salad with carrot', 3.5, True, 'olive-salad',
     [('بدون شطة', 'Mild', 0, None), ('مع شطة', 'With chili', 0, None)]),
    ('pepper-salad', 'سلطة فليفلة', 'Pepper salad', 3.5, True, 'pepper-salad', None),
    ('makdous', 'مقدوس', 'Makdous', 4.0, True, 'makdous', [('بلدي', 'Local', 0, None), ('حمصي', 'Homsi', 1.0, None)]),
    ('shatta-hot', 'شطة بلدية حارة', 'Hot chili paste (shatta)', 2.5, True, 'shatta', None),
    ('jalapeno', 'هلبينو', 'Jalapeño', 3.0, True, 'jalapeno', None),
    ('pickles', 'مخلل', 'Pickles', 2.0, True, 'pickles', [('خيار', 'Cucumber', 0, new('pickles')), ('لفت', 'Turnip', 0, new('pickles-turnip'))]),
    ('pickle-jar', 'مرتبان مخللات', 'Pickle jar', 3.0, False, 'pickle-jar',
     [('فلفل شيري', 'Cherry peppers', 0, None), ('زيتون محشي', 'Stuffed olives', 0, None), ('فلفل محشي', 'Stuffed peppers', 0, None)]),
]
for i, (slug, ar, en, price, bw, img, variants) in enumerate(olives, 1):
    attrs = {**W, **OL} if bw else {**OL, 'size_ar': 'مرتبان', 'size_en': 'Jar'}
    prod(slug, 'olives-pickles', ar, en, price, attrs=attrs, image=new(img), sort=i, variants=variants)


# ---------------------------------------------------------------- SQL
def lit(v):
    if v is None: return 'null'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return repr(round(v, 3))
    return "'" + str(v).replace("'", "''") + "'"

out = ['-- Generated by scripts/catalog/2026-12-07-restructure.py', 'begin;']
for slug, ar, en, dar, den, sort, img in CATEGORIES:
    out.append(f"""insert into public.categories (slug, name_ar, name_en, description_ar, description_en, sort_order, image_path, is_active)
values ({lit(slug)}, {lit(ar)}, {lit(en)}, {lit(dar)}, {lit(den)}, {sort}, {lit(img)}, true)
on conflict (slug) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, description_ar = excluded.description_ar,
  description_en = excluded.description_en, sort_order = excluded.sort_order, image_path = excluded.image_path, is_active = true;""")
for slug in RETIRED_CATEGORIES:
    out.append(f"update public.categories set is_active = false, sort_order = 90 where slug = {lit(slug)};")

for p in P:
    if p['rename_from']:
        out.append(f"update public.products set slug = {lit(p['slug'])} where slug = {lit(p['rename_from'])} "
                   f"and not exists (select 1 from public.products where slug = {lit(p['slug'])});")
    q = {k: v for k, v in p.items() if k == 'active' or v not in (None, False, [], {})}   # absent = keep / default
    out.append(f"select pg_temp.upsert_product({lit(json.dumps(q, ensure_ascii=False, separators=(',', ':')))}::jsonb);")
out.append('commit;')

HELPER = r"""
create or replace function pg_temp.upsert_product(p jsonb) returns void language plpgsql as $$
declare v_cat uuid; v_id uuid; v jsonb; v_vid uuid; v_keep uuid[] := '{}'; n int := 0; r record;
begin
  select id into v_cat from public.categories where slug = p ->> 'cat';
  if v_cat is null then raise exception 'unknown category %', p ->> 'cat'; end if;
  select id into v_id from public.products where slug = p ->> 'slug';
  if v_id is null then
    if p ->> 'name_ar' is null or p ->> 'price' is null then raise exception 'new product % needs names and price', p ->> 'slug'; end if;
    insert into public.products (category_id, slug, name_en, name_ar, description_en, description_ar, base_price, image_path, attributes, sort_order, is_active, is_available)
    values (v_cat, p ->> 'slug', p ->> 'name_en', p ->> 'name_ar', coalesce(p ->> 'desc_en', ''), coalesce(p ->> 'desc_ar', ''),
            (p ->> 'price')::numeric, p ->> 'image', coalesce(p -> 'attrs', '{}'), coalesce((p ->> 'sort')::int, 0),
            (p ->> 'active')::boolean, true)
    returning id into v_id;
  else
    update public.products set
      category_id = v_cat,
      name_ar = coalesce(p ->> 'name_ar', name_ar), name_en = coalesce(p ->> 'name_en', name_en),
      description_ar = coalesce(p ->> 'desc_ar', description_ar), description_en = coalesce(p ->> 'desc_en', description_en),
      base_price = coalesce((p ->> 'price')::numeric, base_price),
      image_path = coalesce(p ->> 'image', image_path),
      gallery = case when (p ->> 'clear_gallery')::boolean then '{}' else gallery end,
      attributes = (attributes - array(select jsonb_array_elements_text(p -> 'drop_attrs'))) || coalesce(p -> 'attrs', '{}'),
      sort_order = coalesce((p ->> 'sort')::int, sort_order),
      is_active = (p ->> 'active')::boolean
    where id = v_id;
  end if;

  if jsonb_typeof(p -> 'variants') = 'array' then
    update public.product_variants set is_default = false where product_id = v_id;
    for v in select value from jsonb_array_elements(p -> 'variants') loop
      n := n + 1;
      select id into v_vid from public.product_variants where product_id = v_id and name_ar = v ->> 0;
      if v_vid is null then
        insert into public.product_variants (product_id, name_ar, name_en, price_delta, is_default, is_available, sort_order, image_path)
        values (v_id, v ->> 0, v ->> 1, (v ->> 2)::numeric, n = 1, true, n, v ->> 3) returning id into v_vid;
      else
        update public.product_variants set name_en = v ->> 1, price_delta = (v ->> 2)::numeric, is_default = (n = 1),
               is_available = true, sort_order = n, image_path = v ->> 3 where id = v_vid;
      end if;
      v_keep := v_keep || v_vid;
    end loop;
    for r in select id from public.product_variants where product_id = v_id and not (id = any (v_keep)) loop
      begin delete from public.product_variants where id = r.id;
      exception when others then update public.product_variants set is_available = false where id = r.id; end;
    end loop;
  end if;
end $$;
"""
print(HELPER)
print('\n'.join(out))
