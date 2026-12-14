import type { Locale } from '@/lib/i18n/config'

/**
 * Privacy policy text. Every statement describes what this codebase actually does (see the comments for where);
 * change it together with the code. {brand}, {address}, {email} and {phone} are filled from Settings → Contact.
 */
export const PRIVACY_UPDATED = '2026-12-14'

export type PolicySection = { id: string; title: string; body?: string[]; list?: string[] }
export type Policy = { title: string; lede: string; updated: string; sections: PolicySection[] }

const ar: Policy = {
  title: 'سياسة الخصوصية',
  lede: 'توضّح هذه الصفحة ما نجمعه من بيانات عندما تستخدم متجر {brand} الإلكتروني، ولماذا نجمعه، وكيف نحميه، وما هي خياراتك.',
  updated: 'آخر تحديث',
  sections: [
    { id: 'who', title: 'من نحن', body: [
      '{brand} محل ألبان ومواد غذائية في {address}. هذا الموقع هو متجرنا الإلكتروني: تطلب أونلاين وتستلم طلبك من المحل.',
      'لأي سؤال أو طلب يخص بياناتك تواصل معنا على {email} أو {phone}.',
    ] },
    { id: 'collect', title: 'البيانات التي نجمعها', list: [
      'عند إنشاء حساب: الاسم الكامل، رقم الهاتف، البريد الإلكتروني، المحافظة والمنطقة واسم الشارع، وكلمة المرور (تُحفظ مشفّرة ولا يمكننا الاطلاع عليها).',
      'عند الطلب: الاسم ورقم الهاتف، والبريد الإلكتروني إن أدخلته، والمنتجات والكميات والمبالغ، وأي ملاحظة تكتبها على الطلب.',
      'عند الاشتراك في النشرة: بريدك الإلكتروني ولغة الموقع التي اشتركت منها.',
      'بيانات تقنية لحماية الموقع: عنوان IP عند تسجيل الدخول وإنشاء الحساب واستعادة كلمة المرور وإرسال الطلبات وتتبّعها والاشتراك في النشرة، وسجلّ للأحداث الأمنية مثل محاولات الدخول الفاشلة.',
      'لا نجمع بيانات بطاقات الدفع: الدفع نقدًا عند استلام الطلب من المحل.',
    ] },
    { id: 'use', title: 'لماذا نستخدم بياناتك', list: [
      'لتجهيز طلبك وتسليمه لك، والتواصل معك بخصوصه، بما في ذلك الاتصال الهاتفي.',
      'لإدارة حسابك وتمكينك من متابعة طلباتك.',
      'لفهم المناطق التي يأتي منها عملاؤنا وتحسين خدماتنا.',
      'لإرسال أخبار المتجر وعروضه، لمن اشترك في النشرة فقط.',
      'لحماية الموقع والحسابات من إساءة الاستخدام ومحاولات الدخول المتكررة.',
    ] },
    { id: 'no-sale', title: 'لا بيع ولا تتبّع إعلاني', body: [
      'لا نبيع بياناتك ولا نؤجّرها لأحد، ولا نستخدم في الموقع أدوات تحليلات أو تتبّع إعلاني من أطراف ثالثة.',
    ] },
    { id: 'share', title: 'مع من نشارك البيانات', list: [
      'فريق المحل المخوّل فقط، وكلٌّ حسب صلاحياته.',
      'مزوّدو خدمات تقنية يعالجون البيانات نيابةً عنّا: Supabase (قاعدة البيانات وتسجيل الدخول ورسائل تأكيد الحساب واستعادة كلمة المرور، وخوادمها في فرانكفورت، ألمانيا) وVercel (استضافة الموقع). لذلك قد تُعالَج بعض بياناتك خارج الأردن.',
      'جهة رسمية مختصة إذا طلبت ذلك وفق القانون.',
      'إذا تواصلت معنا عبر واتساب أو إنستغرام أو فتحت موقعنا على خرائط Google، تنطبق سياسة خصوصية تلك الخدمة على ما تشاركه فيها.',
    ] },
    { id: 'cookies', title: 'ملفات تعريف الارتباط والتخزين في المتصفح', body: [
      'نستخدم فقط ما يلزم لعمل الموقع، ولا نستخدم ملفات تعريف ارتباط للتتبّع أو الإعلانات:',
    ], list: [
      'جلسة تسجيل الدخول، لتبقى مسجّلًا.',
      'لغة الموقع والمظهر (فاتح أو داكن)، لمدة سنة.',
      'تذكّر طلباتك الأخيرة على هذا الجهاز لمدة 30 يومًا، لعرض صفحة تأكيد الطلب.',
      'السلة ومسودة الطلب وإخفاء شريط الإعلانات تُحفظ في متصفحك فقط، ولا تصلنا إلا عندما ترسل طلبك.',
    ] },
    { id: 'retention', title: 'مدة الاحتفاظ بالبيانات', list: [
      'بيانات الحساب: ما دام حسابك قائمًا.',
      'الطلبات: نحتفظ بسجلّها لأغراض المحاسبة وخدمة العملاء.',
      'سجلّات الحدّ من المحاولات (عناوين IP): تُحذف تلقائيًا خلال أسبوع تقريبًا.',
      'سجلّ الأحداث الأمنية: يُحذف تلقائيًا بعد 180 يومًا.',
      'النشرة: حتى تطلب إلغاء اشتراكك.',
    ] },
    { id: 'security', title: 'كيف نحمي بياناتك', body: [
      'الاتصال بالموقع مشفّر (HTTPS)، وكلمات المرور مشفّرة، والوصول إلى البيانات محكوم بصلاحيات على مستوى قاعدة البيانات، مع حدّ لعدد المحاولات وسجلّ للأحداث الأمنية. ومع ذلك لا توجد وسيلة نقل أو تخزين آمنة تمامًا.',
    ] },
    { id: 'rights', title: 'حقوقك', list: [
      'الاطلاع على بيانات حسابك وتعديلها من صفحة «حسابي».',
      'طلب نسخة من بياناتك، أو تصحيحها، أو حذف حسابك، أو إلغاء اشتراكك في النشرة، بمراسلتنا على {email}.',
      'عند حذف الحساب قد نُبقي سجلّ طلباتك السابقة لأغراض المحاسبة.',
    ] },
    { id: 'children', title: 'الأطفال', body: [
      'خدماتنا موجّهة للبالغين، ولا نجمع عن قصد بيانات الأطفال.',
    ] },
    { id: 'changes', title: 'التعديلات على هذه السياسة', body: [
      'قد نحدّث هذه السياسة عند تغيّر طريقة عمل المتجر، وننشر تاريخ آخر تحديث أعلى الصفحة.',
    ] },
  ],
}

const en: Policy = {
  title: 'Privacy policy',
  lede: 'This page explains what data we collect when you use the {brand} online store, why we collect it, how we protect it and what choices you have.',
  updated: 'Last updated',
  sections: [
    { id: 'who', title: 'Who we are', body: [
      '{brand} is a dairy and grocery shop at {address}. This website is our online store: you order online and collect your order from the shop.',
      'For any question or request about your data, contact us at {email} or {phone}.',
    ] },
    { id: 'collect', title: 'Data we collect', list: [
      'When you create an account: your full name, phone number, email, governorate, area and street name, and your password (stored hashed; we cannot read it).',
      'When you order: your name and phone number, your email if you enter it, the products, quantities and amounts, and any note you add to the order.',
      'When you subscribe to the newsletter: your email and the language of the site you subscribed from.',
      'Technical data that protects the site: your IP address when you sign in, create an account, reset a password, place or track an order or subscribe to the newsletter, and a log of security events such as failed sign-ins.',
      'We do not collect payment card data: you pay in cash when you collect your order.',
    ] },
    { id: 'use', title: 'Why we use your data', list: [
      'To prepare and hand over your order and contact you about it, including by phone.',
      'To run your account and let you follow your orders.',
      'To understand which areas our customers come from and improve our service.',
      'To send store news and offers, only to newsletter subscribers.',
      'To protect the site and accounts from abuse and repeated sign-in attempts.',
    ] },
    { id: 'no-sale', title: 'No selling, no ad tracking', body: [
      'We do not sell or rent your data to anyone, and the site uses no third-party analytics or advertising trackers.',
    ] },
    { id: 'share', title: 'Who we share data with', list: [
      'Authorised shop staff only, each according to their role.',
      'Technical providers that process data on our behalf: Supabase (database, sign-in, account confirmation and password reset emails; servers in Frankfurt, Germany) and Vercel (website hosting). Some of your data may therefore be processed outside Jordan.',
      'A competent authority when the law requires it.',
      'If you contact us on WhatsApp or Instagram, or open our location in Google Maps, that service’s own privacy policy applies to what you share there.',
    ] },
    { id: 'cookies', title: 'Cookies and browser storage', body: [
      'We only use what the site needs to work, and no tracking or advertising cookies:',
    ], list: [
      'Your sign-in session, to keep you signed in.',
      'Site language and appearance (light or dark), for one year.',
      'Remembering your recent orders on this device for 30 days, to show the order confirmation page.',
      'Your cart, order draft and the dismissed announcement bar are kept in your browser only and reach us only when you send your order.',
    ] },
    { id: 'retention', title: 'How long we keep data', list: [
      'Account data: for as long as your account exists.',
      'Orders: kept as a record for accounting and customer service.',
      'Rate-limit records (IP addresses): deleted automatically within about a week.',
      'Security event log: deleted automatically after 180 days.',
      'Newsletter: until you ask to unsubscribe.',
    ] },
    { id: 'security', title: 'How we protect your data', body: [
      'Connections to the site are encrypted (HTTPS), passwords are hashed, access to data is enforced by permissions in the database, and repeated attempts are limited and logged. Still, no method of transmission or storage is completely secure.',
    ] },
    { id: 'rights', title: 'Your rights', list: [
      'View and edit your account details on the “My account” page.',
      'Ask for a copy of your data, its correction, deletion of your account or removal from the newsletter by writing to {email}.',
      'When an account is deleted we may keep the record of past orders for accounting.',
    ] },
    { id: 'children', title: 'Children', body: [
      'Our services are meant for adults, and we do not knowingly collect children’s data.',
    ] },
    { id: 'changes', title: 'Changes to this policy', body: [
      'We may update this policy when the way the store works changes, and we show the date of the last update at the top of this page.',
    ] },
  ],
}

export const privacyPolicy = (l: Locale): Policy => (l === 'ar' ? ar : en)
