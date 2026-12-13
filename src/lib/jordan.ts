/**
 * Jordan's 12 governorates and their main areas, for the customer's location (sign-up and profile).
 * Amman comes first and lists its districts and neighbourhoods; the other governorates list their
 * main towns and districts. A customer whose area is missing can type it in.
 */
export type Area = { ar: string; en: string }
export type Governorate = { key: string; ar: string; en: string; areas: Area[] }

const a = (ar: string, en: string): Area => ({ ar, en })

export const GOVERNORATES: Governorate[] = [
  {
    key: 'amman', ar: 'عمّان', en: 'Amman', areas: [
      a('العبدلي', 'Abdali'), a('عبدون', 'Abdoun'), a('جبل عمّان', 'Jabal Amman'), a('اللويبدة', 'Jabal Al-Weibdeh'),
      a('جبل الحسين', 'Jabal Al-Hussein'), a('الشميساني', 'Shmeisani'), a('الصويفية', 'Sweifieh'), a('أم أذينة', 'Um Uthaina'),
      a('الرابية', 'Al-Rabieh'), a('دير غبار', 'Deir Ghbar'), a('الجاردنز', 'Gardens'), a('تلاع العلي', "Tla' Al-Ali"),
      a('خلدا', 'Khalda'), a('دابوق', 'Dabouq'), a('الجبيهة', 'Jubeiha'), a('صويلح', 'Sweileh'), a('شفا بدران', 'Shafa Badran'),
      a('أبو نصير', 'Abu Nseir'), a('ضاحية الرشيد', 'Dahiyat Al-Rasheed'), a('المدينة الرياضية', 'Sports City'),
      a('الجامعة الأردنية', 'University of Jordan area'), a('مرج الحمام', 'Marj Al-Hamam'), a('ناعور', 'Naour'),
      a('وادي السير', 'Wadi Al-Seer'), a('البيادر', 'Al-Bayader'), a('الدوار السابع', '7th Circle'), a('الكرسي', 'Al-Kursi'),
      a('أم السماق', 'Um Al-Summaq'), a('الروابي', 'Al-Rawabi'), a('ضاحية الأمير راشد', 'Dahiyat Prince Rashid'),
      a('ضاحية الياسمين', 'Dahiyat Al-Yasmeen'), a('خريبة السوق', 'Khraibet Al-Souq'), a('اليادودة', 'Al-Yadudah'),
      a('جاوا', 'Jawa'), a('القويسمة', 'Al-Quwaysimah'), a('أبو علندا', 'Abu Alanda'), a('الجويدة', 'Al-Juwaideh'),
      a('المقابلين', 'Al-Muqabalain'), a('أم قصير', 'Um Qusair'), a('البنيات', 'Al-Bunayyat'), a('الهاشمي الشمالي', 'Al-Hashmi Al-Shamali'),
      a('الهاشمي الجنوبي', 'Al-Hashmi Al-Janoubi'), a('ماركا الشمالية', 'Marka Al-Shamaliya'), a('ماركا الجنوبية', 'Marka Al-Janoubiya'),
      a('طارق', 'Tareq'), a('رغدان', 'Raghadan'), a('جبل النزهة', 'Jabal Al-Nuzha'), a('جبل النصر', 'Jabal Al-Nasr'),
      a('جبل التاج', 'Jabal Al-Taj'), a('جبل الجوفة', 'Jabal Al-Jofeh'), a('الأشرفية', 'Al-Ashrafieh'), a('الوحدات', 'Al-Wehdat'),
      a('جبل النظيف', 'Jabal Al-Natheef'), a('المحطة', 'Al-Mahatta'), a('رأس العين', 'Ras Al-Ain'), a('وسط البلد', 'Downtown'),
      a('جبل القلعة', 'Jabal Al-Qalaa'), a('حي نزال', 'Hai Nazzal'), a('بدر', 'Badr'), a('بدر الجديدة', 'Badr Al-Jadida'),
      a('زهران', 'Zahran'), a('اليرموك', 'Al-Yarmouk'), a('النصر', 'Al-Nasr'), a('بسمان', 'Basman'), a('طبربور', 'Tabarbour'),
      a('أبو عليا', 'Abu Alia'), a('عين غزال', 'Ain Ghazal'), a('الزهور', 'Al-Zohour'), a('أحد', 'Uhud'), a('سحاب', 'Sahab'),
      a('الموقر', 'Al-Muwaqqar'), a('الجيزة', 'Al-Jizah'), a('أم الحيران', 'Um Al-Heiran'), a('المنارة', 'Al-Manara'),
      a('ضاحية الحاج حسن', 'Dahiyat Al-Haj Hassan'), a('الجندويل', 'Al-Jandaweel'), a('طريق المطار', 'Airport Road'),
      a('أم البساتين', 'Um Al-Basatin'), a('الذهيبة', 'Al-Thuhaibah'),
    ],
  },
  {
    key: 'irbid', ar: 'إربد', en: 'Irbid', areas: [
      a('مدينة إربد', 'Irbid city'), a('الرمثا', 'Ramtha'), a('بني كنانة', 'Bani Kinanah'), a('الكورة', 'Al-Koura'),
      a('الأغوار الشمالية', 'Northern Ghor'), a('بني عبيد', 'Bani Obeid'), a('المزار الشمالي', 'Al-Mazar Al-Shamali'),
      a('الطيبة', 'Al-Taybeh'), a('الوسطية', 'Al-Wastiyya'), a('الحصن', 'Al-Husn'), a('الصريح', 'Al-Sarih'), a('إيدون', 'Aydoun'), a('حوارة', 'Huwwarah'),
    ],
  },
  {
    key: 'zarqa', ar: 'الزرقاء', en: 'Zarqa', areas: [
      a('مدينة الزرقاء', 'Zarqa city'), a('الرصيفة', 'Russeifa'), a('الزرقاء الجديدة', 'New Zarqa'), a('الهاشمية', 'Al-Hashimiya'),
      a('الأزرق', 'Al-Azraq'), a('الضليل', 'Al-Dhlail'), a('بيرين', 'Bireen'), a('السخنة', 'Al-Sukhna'), a('عوجان', 'Awajan'), a('حي معصوم', 'Hai Masoum'),
    ],
  },
  {
    key: 'balqa', ar: 'البلقاء', en: 'Balqa', areas: [
      a('السلط', 'Salt'), a('الفحيص', 'Fuheis'), a('ماحص', 'Mahis'), a('عين الباشا', 'Ain Al-Basha'), a('البقعة', "Al-Baqa'a"),
      a('صافوط', 'Safut'), a('دير علا', 'Deir Alla'), a('الشونة الجنوبية', 'South Shouneh'),
    ],
  },
  {
    key: 'mafraq', ar: 'المفرق', en: 'Mafraq', areas: [
      a('مدينة المفرق', 'Mafraq city'), a('الخالدية', 'Al-Khalidiya'), a('أم الجمال', 'Umm Al-Jimal'), a('البادية الشمالية', 'Northern Badia'),
      a('البادية الشمالية الغربية', 'Northwestern Badia'), a('الرويشد', 'Al-Ruwaished'),
    ],
  },
  {
    key: 'jerash', ar: 'جرش', en: 'Jerash', areas: [
      a('مدينة جرش', 'Jerash city'), a('سوف', 'Souf'), a('ساكب', 'Sakib'), a('برما', 'Burma'), a('المصطبة', 'Al-Mastaba'),
    ],
  },
  {
    key: 'ajloun', ar: 'عجلون', en: 'Ajloun', areas: [
      a('مدينة عجلون', 'Ajloun city'), a('كفرنجة', 'Kufranjah'), a('عنجرة', 'Anjara'), a('عين جنا', 'Ain Janna'), a('صخرة', 'Sakhra'), a('عرجان', 'Orjan'),
    ],
  },
  {
    key: 'madaba', ar: 'مادبا', en: 'Madaba', areas: [
      a('مدينة مادبا', 'Madaba city'), a('ذيبان', 'Dhiban'), a('ماعين', "Ma'in"), a('مليح', 'Mleeh'), a('الفيصلية', 'Al-Faisaliya'),
    ],
  },
  {
    key: 'karak', ar: 'الكرك', en: 'Karak', areas: [
      a('مدينة الكرك', 'Karak city'), a('مؤتة', "Mu'tah"), a('المزار الجنوبي', 'Al-Mazar Al-Janoubi'), a('القصر', 'Al-Qasr'),
      a('الأغوار الجنوبية', 'Southern Ghor'), a('عي', 'Ay'), a('فقوع', "Faqqu'"), a('القطرانة', 'Al-Qatraneh'),
    ],
  },
  {
    key: 'tafilah', ar: 'الطفيلة', en: 'Tafilah', areas: [
      a('مدينة الطفيلة', 'Tafilah city'), a('بصيرا', 'Busaira'), a('الحسا', 'Al-Hasa'),
    ],
  },
  {
    key: 'maan', ar: 'معان', en: "Ma'an", areas: [
      a('مدينة معان', "Ma'an city"), a('البتراء (وادي موسى)', 'Petra (Wadi Musa)'), a('الشوبك', 'Shobak'), a('الحسينية', 'Al-Husseiniya'),
    ],
  },
  {
    key: 'aqaba', ar: 'العقبة', en: 'Aqaba', areas: [
      a('مدينة العقبة', 'Aqaba city'), a('القويرة', 'Al-Quwayra'), a('وادي رم', 'Wadi Rum'), a('الديسة', 'Disi'),
    ],
  },
]

export const governorate = (key: string | null | undefined) => GOVERNORATES.find((g) => g.key === key) ?? null
export const isInAmman = (key: string | null | undefined) => key === 'amman'

/** Arabic/Latin search key: no diacritics or tatweel, one alef, ة→ه, ى→ي, lower case. */
export function searchKey(s: string) {
  return s
    .normalize('NFKD')
    .replace(/[ً-ٰٟـ̀-ͯ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[-'’`.()]/g, ' ').replace(/\s+/g, ' ')
    .trim().toLowerCase()
}

/** Shows a saved area in the reader's language (custom areas are shown as typed). */
export function areaLabel(govKey: string | null | undefined, area: string | null | undefined, locale: 'ar' | 'en') {
  if (!area) return ''
  const hit = governorate(govKey)?.areas.find((x) => x.ar === area)
  return hit ? hit[locale] : area
}
