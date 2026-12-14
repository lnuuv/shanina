import type { Locale } from '@/lib/i18n/config'
import type { Policy, PolicySection } from './privacy'

/**
 * Terms of use — DRAFT. Every statement describes what this codebase actually does today (account needed to order,
 * pickup from the store, cash on pickup, prices and stock checked by the database); change it together with the code.
 * Anything that is a business or legal decision is NOT written as a rule: it is listed under `pending` for the store
 * to decide. {brand}, {address} and {contact} are filled from Settings → Contact.
 *
 * When the store has approved the text: write its decisions into `sections`, update TERMS_UPDATED and set TERMS_DRAFT
 * to false. The draft notice and the pending list then disappear, and the page is indexed and added to the sitemap.
 */
export const TERMS_DRAFT: boolean = true
export const TERMS_UPDATED = '2026-12-14'

type Terms = Policy & { draft: { title: string; body: string } }
type Source = Terms & { pending: PolicySection }

const ar: Source = {
  title: 'شروط الاستخدام',
  lede: 'توضّح هذه الصفحة كيف يعمل الطلب من متجر {brand} الإلكتروني وما الذي تتوقعه عند استخدامه.',
  updated: 'آخر تحديث',
  draft: {
    title: 'مسودة بانتظار موافقة المتجر',
    body: 'لم يعتمد المتجر هذا النص بعد، وقد يتغيّر قبل اعتماده. يصف النص طريقة عمل الموقع حاليًا فقط، والنقاط التي لم يقرّرها المتجر مذكورة في آخر الصفحة.',
  },
  sections: [
    { id: 'about', title: 'عن المتجر', body: [
      '{brand} محل ألبان ومواد غذائية في {address}. هذا الموقع هو متجرنا الإلكتروني: تطلب أونلاين وتستلم طلبك من المحل.',
    ] },
    { id: 'account', title: 'الحساب', list: [
      'يمكنك تصفّح المنتجات والأسعار دون حساب، أما إرسال الطلب فيحتاج إلى تسجيل الدخول.',
      'نستخدم الاسم ورقم الهاتف المكتوبين في الطلب للتواصل معك بخصوصه، لذا تأكد من صحتهما.',
      'يحدّ الموقع من عدد محاولات الدخول والطلبات المتكررة لحماية الحسابات والمتجر.',
    ] },
    { id: 'orders', title: 'الطلب', list: [
      'تظهر لك المنتجات والكميات والمبلغ الإجمالي قبل إرسال الطلب، ويظهر لك رقم الطلب بعد إرساله.',
      'يُتحقَّق من توفّر المنتجات لحظة إرسال الطلب. إذا لم يعد أحدها متوفرًا فلا يُقبل الطلب حتى تعدّله.',
      'يمكنك متابعة حالة طلبك من صفحة «تتبّع الطلب» برقم الطلب ورقم الهاتف، أو من حسابك.',
      'لا يمكن تعديل الطلب أو إلغاؤه من الموقع بعد إرساله. لأي سؤال عن طلبك تواصل معنا عبر {contact}.',
      'قد يوقف المتجر استقبال الطلبات مؤقتًا، ويظهر ذلك في صفحة إتمام الطلب.',
    ] },
    { id: 'prices', title: 'الأسعار والخصومات', list: [
      'الأسعار معروضة بالدينار الأردني، ويحسب نظامنا المبلغ النهائي لحظة إرسال الطلب بالأسعار المعتمدة في تلك اللحظة.',
      'إذا استخدمت رمز خصم، يُتحقَّق من صلاحيته وشروطه عند إرسال الطلب، ويظهر الخصم في ملخّص الطلب.',
    ] },
    { id: 'pickup', title: 'الاستلام والدفع', list: [
      'تُستلم الطلبات من المحل في {address}. لا تتوفر خدمة التوصيل حاليًا.',
      'تظهر حالة الطلب عندما يصبح جاهزًا للاستلام في صفحة «تتبّع الطلب».',
      'الدفع نقدًا عند استلام الطلب من المحل. لا يستقبل الموقع بطاقات الدفع.',
    ] },
    { id: 'privacy', title: 'بياناتك', body: [
      'توضّح صفحة «سياسة الخصوصية» البيانات التي نجمعها وكيف نستخدمها ونحميها.',
    ] },
    { id: 'contact', title: 'التواصل معنا', body: [
      'لأي سؤال عن هذه الشروط أو عن طلبك تواصل معنا عبر {contact}.',
    ] },
  ],
  pending: { id: 'pending', title: 'نقاط بانتظار قرار المتجر', body: ['لم تُحدَّد هذه النقاط بعد، ولا يُعتمد النص قبل كتابتها:'], list: [
    'إلغاء الطلب أو تعديله: حتى متى يمكن ذلك، وكيف.',
    'الإرجاع والاستبدال واسترداد المبلغ، خاصة للمنتجات الطازجة والمبرّدة.',
    'المدة التي يبقى فيها الطلب محفوظًا قبل استلامه، وما يحدث إذا لم يُستلم.',
    'ما يحدث إذا تبيّن خطأ في سعر أو وصف منتج بعد الطلب، أو تعذّر تجهيز أحد المنتجات.',
    'حدود المسؤولية، والقانون والجهة المختصة بأي خلاف.',
    'ملكية صور الموقع ونصوصه وشعاره، وشروط استخدامها.',
    'كيف يُبلَّغ العملاء عند تغيير هذه الشروط.',
  ] },
}

const en: Source = {
  title: 'Terms of use',
  lede: 'This page explains how ordering from the {brand} online store works and what to expect when you use it.',
  updated: 'Last updated',
  draft: {
    title: 'Draft awaiting the store’s approval',
    body: 'The store has not approved this text yet, and it may change before it does. It only describes how the site works today; the points the store has not decided are listed at the end of the page.',
  },
  sections: [
    { id: 'about', title: 'About the store', body: [
      '{brand} is a dairy and grocery shop at {address}. This website is our online store: you order online and collect your order from the shop.',
    ] },
    { id: 'account', title: 'Your account', list: [
      'You can browse products and prices without an account. Placing an order requires signing in.',
      'We use the name and phone number on the order to contact you about it, so please check that they are correct.',
      'The site limits repeated sign-in attempts and orders to protect accounts and the store.',
    ] },
    { id: 'orders', title: 'Ordering', list: [
      'You see the products, quantities and total before you send the order, and your order number is shown afterwards.',
      'Availability is checked at the moment you send the order. If an item is no longer available, the order is not accepted until you change it.',
      'You can follow your order on the “Track order” page with the order number and phone number, or from your account.',
      'An order cannot be changed or cancelled on the site after it is sent. For any question about your order, contact us through {contact}.',
      'The store may pause new orders for a time. The checkout page says so when it does.',
    ] },
    { id: 'prices', title: 'Prices and discounts', list: [
      'Prices are shown in Jordanian dinars. Our system calculates the final amount when you send the order, using the prices in force at that moment.',
      'If you use a discount code, its validity and conditions are checked when you send the order, and the discount appears in the order summary.',
    ] },
    { id: 'pickup', title: 'Pickup and payment', list: [
      'Orders are collected from the store at {address}. Delivery is not available at the moment.',
      'The “Track order” page shows when your order is ready to collect.',
      'You pay in cash when you collect your order. The site does not take payment cards.',
    ] },
    { id: 'privacy', title: 'Your data', body: [
      'The “Privacy policy” page explains what data we collect and how we use and protect it.',
    ] },
    { id: 'contact', title: 'Contact us', body: [
      'For any question about these terms or your order, contact us through {contact}.',
    ] },
  ],
  pending: { id: 'pending', title: 'Points awaiting the store’s decision', body: ['These points are not decided yet, and the text is not final until they are written:'], list: [
    'Cancelling or changing an order: until when it is possible, and how.',
    'Returns, exchanges and refunds, especially for fresh and chilled products.',
    'How long an order is kept before it is collected, and what happens if it is not.',
    'What happens if a price or product description turns out to be wrong after an order, or an item cannot be prepared.',
    'Limits of liability, and the law and authority that apply to a dispute.',
    'Ownership of the site’s photos, texts and logo, and how they may be used.',
    'How customers are told when these terms change.',
  ] },
}

export function termsOfUse(l: Locale): Terms {
  const { pending, ...t } = l === 'ar' ? ar : en
  return TERMS_DRAFT ? { ...t, sections: [...t.sections, pending] } : t
}
