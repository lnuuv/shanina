'use client'
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin, Search } from 'lucide-react'
import { useLocale } from '@/components/providers/locale'
import { GOVERNORATES, governorate, isInAmman, searchKey } from '@/lib/jordan'

type Props = { defaultGovernorate?: string | null; defaultArea?: string | null; defaultStreet?: string | null }

/**
 * Where the customer lives: governorate (12, Amman first) → area (searchable; a missing area can be typed in)
 * → street name. Submits `governorate` (key), `area` (Arabic name, or the typed text) and `street`.
 */
export function LocationPicker({ defaultGovernorate, defaultArea, defaultStreet }: Props) {
  const { locale, dict } = useLocale()
  const t = dict.account.location
  const id = useId()
  const [gov, setGov] = useState<string | null>(governorate(defaultGovernorate)?.key ?? null)
  const [area, setArea] = useState<string>(defaultArea ?? '')
  const g = governorate(gov)
  const labelOf = (value: string) => g?.areas.find((x) => x.ar === value)?.[locale] ?? value
  const [query, setQuery] = useState(() => (defaultArea ? (governorate(defaultGovernorate)?.areas.find((x) => x.ar === defaultArea)?.[locale] ?? defaultArea) : ''))

  // governorate list
  const [govOpen, setGovOpen] = useState(false)
  const [govActive, setGovActive] = useState(0)
  const govBtn = useRef<HTMLButtonElement>(null)
  const govBox = useRef<HTMLDivElement>(null)
  const govInput = useRef<HTMLInputElement>(null)

  // area combobox
  const [areaOpen, setAreaOpen] = useState(false)
  const [areaActive, setAreaActive] = useState(0)
  const areaInput = useRef<HTMLInputElement>(null)
  const areaBox = useRef<HTMLDivElement>(null)

  type Option = { value: string; label: string; custom?: boolean }
  // Search keys are built once per governorate, not on every keystroke.
  const indexed = useMemo(() => (g ? g.areas.map((x) => ({ x, ar: searchKey(x.ar), en: searchKey(x.en) })) : []), [g])
  // Typing stays instant: the list is filtered from a deferred copy of the text, so React redraws it only
  // when the browser is free (the same effect as debouncing, without the delay on a fast phone).
  const deferredQuery = useDeferredValue(query)
  const options = useMemo((): Option[] => {
    if (!g) return []
    const q = searchKey(deferredQuery)
    const list = indexed
      .filter((i) => !q || i.ar.includes(q) || i.en.includes(q))
      .map(({ x }): Option => ({ value: x.ar, label: x[locale] }))
    const exact = list.some((o) => searchKey(o.label) === q)
    if (q && !exact && deferredQuery.trim().length <= 80) list.push({ value: deferredQuery.trim(), label: t.useCustom.replace('{q}', deferredQuery.trim()), custom: true })
    return list
  }, [g, indexed, deferredQuery, locale, t.useCustom])

  // close the popups when clicking elsewhere
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node
      if (govOpen && !govBox.current?.contains(n) && !govBtn.current?.contains(n)) setGovOpen(false)
      if (areaOpen && !areaBox.current?.contains(n) && !areaInput.current?.contains(n)) setAreaOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [govOpen, areaOpen])

  // the area field reports itself invalid until an area is chosen
  useEffect(() => {
    govInput.current?.setCustomValidity(gov ? '' : t.chooseGov)
    areaInput.current?.setCustomValidity(gov && !area ? t.pickArea : '')
  }, [gov, area, t.pickArea, t.chooseGov])

  const pickGov = (key: string) => {
    if (key !== gov) { setArea(''); setQuery('') }
    setGov(key)
    setGovOpen(false)
    window.setTimeout(() => areaInput.current?.focus(), 0)
  }
  const pickArea = (value: string) => {
    setArea(value)
    setQuery(labelOf(value))
    setAreaOpen(false)
  }

  const govListId = `${id}-govs`
  const areaListId = `${id}-areas`

  return (
    <fieldset className="space-y-4">
      <legend className="label mb-1 block">{t.title}</legend>
      <p className="hint -mt-2">{t.hint}</p>

      {/* Governorate */}
      <div className="relative">
        <span id={`${id}-gl`} className="label mb-2 block">{t.governorate}</span>
        <input ref={govInput} name="governorate" value={gov ?? ''} required readOnly tabIndex={-1} aria-hidden
          className="pointer-events-none absolute bottom-0 start-4 h-px w-px opacity-0" />
        <button ref={govBtn} type="button" aria-haspopup="listbox" aria-expanded={govOpen} aria-controls={govListId} aria-labelledby={`${id}-gl ${id}-gv`}
          onClick={() => { setGovActive(Math.max(0, GOVERNORATES.findIndex((x) => x.key === gov))); setGovOpen((o) => !o) }}
          onKeyDown={(e) => {
            if (!govOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setGovOpen(true); return }
            if (!govOpen) return
            if (e.key === 'ArrowDown') { e.preventDefault(); setGovActive((i) => Math.min(GOVERNORATES.length - 1, i + 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setGovActive((i) => Math.max(0, i - 1)) }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickGov(GOVERNORATES[govActive].key) }
            else if (e.key === 'Escape') { e.preventDefault(); setGovOpen(false) }
          }}
          className="input flex w-full items-center justify-between gap-3 text-start">
          <span id={`${id}-gv`} className={g ? '' : 'text-muted'}>{g ? g[locale] : t.chooseGov}</span>
          <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted transition-transform ${govOpen ? 'rotate-180' : ''}`} />
        </button>
        {govOpen && (
          <div ref={govBox} className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface shadow-xl">
            <ul id={govListId} role="listbox" aria-labelledby={`${id}-gl`} aria-activedescendant={`${id}-g-${govActive}`} className="grid max-h-72 grid-cols-2 gap-1 overflow-auto p-2 sm:grid-cols-3">
              {GOVERNORATES.map((x, i) => (
                <li key={x.key} id={`${id}-g-${i}`} role="option" aria-selected={x.key === gov}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => pickGov(x.key)} onPointerEnter={() => setGovActive(i)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm ${i === govActive ? 'bg-brand-soft text-ink' : ''} ${i === 0 ? 'font-semibold' : ''}`}>
                  {x[locale]}
                  {x.key === gov && <Check size={15} aria-hidden className="text-brand" />}
                </li>
              ))}
            </ul>
          </div>
        )}
        {g && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
            <MapPin size={13} aria-hidden />{isInAmman(gov) ? t.inAmman : t.outAmman}
          </p>
        )}
      </div>

      {/* Area */}
      <div className="relative">
        <label htmlFor={`${id}-a`} className="label mb-2 block">{t.area}</label>
        <input type="hidden" name="area" value={area} />
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input ref={areaInput} id={`${id}-a`} type="text" role="combobox" aria-expanded={areaOpen} aria-controls={areaListId} aria-autocomplete="list"
            aria-activedescendant={areaOpen && options[areaActive] ? `${id}-a-${areaActive}` : undefined}
            disabled={!g} required={!!g} autoComplete="off" maxLength={80} value={query} placeholder={g ? t.searchArea : t.chooseGovFirst}
            onChange={(e) => { setQuery(e.target.value); setArea(''); setAreaActive(0); setAreaOpen(true) }}
            onFocus={() => setAreaOpen(true)}
            onBlur={() => {
              // an exact match counts as chosen; otherwise fall back to the chosen area
              const q = searchKey(query)
              const hit = g?.areas.find((x) => searchKey(x.ar) === q || searchKey(x.en) === q)
              if (hit) pickArea(hit.ar)
              else if (area) setQuery(labelOf(area))
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAreaOpen(true); setAreaActive((i) => Math.min(options.length - 1, i + 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setAreaActive((i) => Math.max(0, i - 1)) }
              else if (e.key === 'Enter' && areaOpen && options[areaActive]) { e.preventDefault(); pickArea(options[areaActive].value) }
              else if (e.key === 'Escape') setAreaOpen(false)
            }}
            className="input w-full ps-10" />
        </div>
        {areaOpen && g && (
          <div ref={areaBox} className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-[var(--radius-md)] border border-line bg-surface shadow-xl">
            {options.length === 0 ? <p className="px-4 py-3 text-sm text-muted">{t.noArea}</p> : (
              <ul id={areaListId} role="listbox" aria-label={t.area} className="max-h-64 overflow-auto p-1.5">
                {options.map((o, i) => (
                  <li key={`${o.custom ? 'c' : 'a'}-${o.value}`} id={`${id}-a-${i}`} role="option" aria-selected={o.value === area}
                    onPointerDown={(e) => e.preventDefault()} onClick={() => pickArea(o.value)} onPointerEnter={() => setAreaActive(i)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-sm ${i === areaActive ? 'bg-brand-soft text-ink' : ''} ${o.custom ? 'italic text-ink-soft' : ''}`}>
                    {o.label}
                    {o.value === area && <Check size={15} aria-hidden className="text-brand" />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Street */}
      <div>
        <label htmlFor={`${id}-s`} className="label mb-2 block">{t.street}</label>
        <input id={`${id}-s`} name="street" required maxLength={120} autoComplete="address-line1" defaultValue={defaultStreet ?? ''} placeholder={t.streetPlaceholder} className="input" />
      </div>
    </fieldset>
  )
}
