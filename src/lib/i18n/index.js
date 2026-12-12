import { ar } from './dictionaries/ar';
import { en } from './dictionaries/en';
const dictionaries = { ar, en };
export function getDictionary(locale) {
    return dictionaries[locale];
}
/** Fills {placeholders}: fmt('Only {n} left', { n: 3 }) */
export function fmt(template, values) {
    return template.replace(/\{(\w+)\}/g, (_, k) => (k in values ? String(values[k]) : `{${k}}`));
}
const pluralRules = {};
/** Picks the right form for a count (Arabic has zero/one/two/few/many/other): plural('ar', dict.shop.results, 6) → '6 منتجات' */
export function plural(locale, forms, n) {
    const rules = (pluralRules[locale] ??= new Intl.PluralRules(locale === 'ar' ? 'ar' : 'en'));
    return fmt(forms[rules.select(n)] ?? forms.other, { n });
}
/** Translates a database error key (e.g. "out_of_stock") into a message. */
export function errorMessage(dict, key) {
    const errors = dict.errors;
    return (key && errors[key]) || errors.generic;
}
