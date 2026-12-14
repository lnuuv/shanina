'use client'
import { useEffect, useId, useRef, useState } from 'react'

export type Point = { label: string; short?: string; value: number; display: string }

function niceMax(v: number) {
  if (v <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / exp
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * exp
}
const compact = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n * 100) / 100))

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/**
 * Single-series column chart (one hue, 4px rounded caps, ≤24px columns, hairline grid).
 * Every column is a focusable hit target with a tooltip; the max is labeled on its cap;
 * a table view carries every value without hovering.
 */
/** Arabic dates carry right-to-left marks ("13‏/12"); inside the left-to-right SVG they reorder to "1312/". */
const axisText = (s: string) => s.replace(/[\u200e\u200f\u061c]/g, '')

export function ColumnChart({ data, title, height = 220, tableLabel, emptyText }: { data: Point[]; title: string; height?: number; tableLabel: string; emptyText?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const id = useId()
  const max = Math.max(0, ...data.map((p) => p.value))
  const top = niceMax(max)
  const padL = 44, padR = 8, padT = 22, padB = 24
  const innerW = Math.max(0, width - padL - padR)
  const innerH = height - padT - padB
  const slot = data.length ? innerW / data.length : 0
  const bw = Math.max(2, Math.min(24, slot * 0.62))
  const y = (v: number) => padT + innerH - (v / top) * innerH
  const ticks = [0, top / 2, top]
  const maxIdx = data.findIndex((p) => p.value === max && max > 0)
  const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 56))))
  const empty = max <= 0

  return (
    <figure className="relative" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="sr-only">{title}</figcaption>
      <div ref={ref} dir="ltr" className="relative w-full" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={title}>
            {ticks.map((t) => (
              <g key={t}>
                <line className="chart-grid" x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} />
                <text className="chart-axis" x={padL - 8} y={y(t) + 4} textAnchor="end">{compact(t)}</text>
              </g>
            ))}
            {data.map((p, i) => {
              const cx = padL + slot * i + slot / 2
              const h = Math.max(0, y(0) - y(p.value))
              const x = cx - bw / 2
              const r = Math.min(4, bw / 2, h)
              const yTop = y(0) - h
              const path = h <= 0 ? '' : `M${x},${y(0)} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + bw - r} Q${x + bw},${yTop} ${x + bw},${yTop + r} V${y(0)} Z`
              return (
                <g key={i}>
                  <rect className="chart-hit" x={padL + slot * i} y={padT} width={slot} height={innerH} fill="transparent" tabIndex={0} role="img"
                    aria-label={`${p.label}: ${p.display}`} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
                  {path && <path className="chart-bar" d={path} pointerEvents="none" style={{ opacity: hover != null && hover !== i ? 0.55 : 1 }} />}
                  {i === maxIdx && h > 0 && hover == null && (
                    <text className="chart-axis" x={cx} y={yTop - 6} textAnchor="middle" style={{ fill: 'var(--ink)', fontWeight: 600 }}>{p.display}</text>
                  )}
                  {(i % every === 0 || i === data.length - 1) && (
                    <text className="chart-axis" x={cx} y={height - 6} textAnchor="middle">{axisText(p.short ?? p.label)}</text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
        {empty && emptyText && <p className="absolute inset-0 grid place-items-center text-sm text-muted">{emptyText}</p>}
        {hover != null && data[hover] && width > 0 && (
          <div role="presentation" className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-[var(--radius-sm)] border border-line bg-bg px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(padL + slot * hover + slot / 2, 60), width - 60), top: Math.max(0, y(data[hover].value) - 58) }}>
            <p className="num text-sm font-semibold text-ink">{data[hover].display}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-muted"><span className="inline-block h-0.5 w-3 rounded bg-[var(--chart-1)]" />{data[hover].label}</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-xs text-muted">
        <summary className="cursor-pointer select-none hover:text-ink">{tableLabel}</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-[var(--radius-sm)] border border-line">
          <table className="atable"><tbody>
            {data.map((p, i) => <tr key={i}><td>{p.label}</td><td className="num text-end">{p.display}</td></tr>)}
          </tbody></table>
        </div>
      </details>
    </figure>
  )
}

/** Ranked horizontal bars (one hue), value at the tip, name in the row label. */
export function BarList({ rows, emptyText }: { rows: { label: string; value: number; display: string; href?: string }[]; emptyText: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (!rows.length || max <= 0) return <p className="py-6 text-center text-sm text-muted">{emptyText}</p>
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_1fr]" title={`${r.label}: ${r.display}`}>
          <span className="truncate text-ink-soft">{r.label}</span>
          <span className="flex items-center gap-2" dir="ltr">
            <span className="h-3 rounded-e-[4px] bg-[var(--chart-1)]" style={{ width: `${Math.max(1.5, (r.value / max) * 78)}%` }} aria-hidden />
            {/* the bar grows from the left in both languages; the text keeps its own direction ("123.500 د.أ · 19") */}
            <span dir="auto" className="num shrink-0 font-medium text-ink">{r.display}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
