import { ar } from './dictionaries/ar'
import { en, type Dictionary } from './dictionaries/en'
import type { Locale } from './config'

export type { Dictionary }
const dictionaries: Record<Locale, Dictionary> = { ar, en }

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale]
}

/** Fills {placeholders}: fmt('Only {n} left', { n: 3 }) */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in values ? String(values[k]) : `{${k}}`))
}

/** Translates a database error key (e.g. "out_of_stock") into a message. */
export function errorMessage(dict: Dictionary, key: string | null | undefined): string {
  const errors = dict.errors as Record<string, string>
  return (key && errors[key]) || errors.generic
}
