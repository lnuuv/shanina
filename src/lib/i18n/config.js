export const locales = ['ar', 'en'];
export const defaultLocale = 'ar';
export const isLocale = (v) => !!v && locales.includes(v);
export const dirOf = (l) => (l === 'ar' ? 'rtl' : 'ltr');
export const otherLocale = (l) => (l === 'ar' ? 'en' : 'ar');
/** Picks the field for the current language with a fallback to the other one: pick(p, 'name', 'ar'). */
export function pick(obj, field, locale) {
    if (!obj)
        return '';
    const a = obj[`${field}_${locale}`];
    const b = obj[`${field}_${otherLocale(locale)}`];
    return (typeof a === 'string' && a) || (typeof b === 'string' && b) || '';
}
/** Prefixes an internal path with the locale: href('ar', '/shop') → /ar/shop */
export const href = (l, path = '/') => `/${l}${path === '/' ? '' : path.startsWith('/') ? path : `/${path}`}`;
