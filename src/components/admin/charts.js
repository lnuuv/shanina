'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
function niceMax(v) {
    if (v <= 0)
        return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / exp;
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * exp;
}
const compact = (n) => (n >= 10000 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(Math.round(n * 100) / 100));
function useWidth() {
    const ref = useRef(null);
    const [w, setW] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, w];
}
/**
 * Single-series column chart (one hue, 4px rounded caps, ≤24px columns, hairline grid).
 * Every column is a focusable hit target with a tooltip; the max is labeled on its cap;
 * a table view carries every value without hovering.
 */
export function ColumnChart({ data, title, height = 220, tableLabel, emptyText }) {
    const [ref, width] = useWidth();
    const [hover, setHover] = useState(null);
    const id = useId();
    const max = Math.max(0, ...data.map((p) => p.value));
    const top = niceMax(max);
    const padL = 44, padR = 8, padT = 22, padB = 24;
    const innerW = Math.max(0, width - padL - padR);
    const innerH = height - padT - padB;
    const slot = data.length ? innerW / data.length : 0;
    const bw = Math.max(2, Math.min(24, slot * 0.62));
    const y = (v) => padT + innerH - (v / top) * innerH;
    const ticks = [0, top / 2, top];
    const maxIdx = data.findIndex((p) => p.value === max && max > 0);
    const every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 56))));
    const empty = max <= 0;
    return (_jsxs("figure", { className: "relative", "aria-labelledby": `${id}-t`, children: [_jsx("figcaption", { id: `${id}-t`, className: "sr-only", children: title }), _jsxs("div", { ref: ref, dir: "ltr", className: "relative w-full", style: { height }, children: [width > 0 && (_jsxs("svg", { width: width, height: height, role: "img", "aria-label": title, children: [ticks.map((t) => (_jsxs("g", { children: [_jsx("line", { className: "chart-grid", x1: padL, x2: width - padR, y1: y(t), y2: y(t) }), _jsx("text", { className: "chart-axis", x: padL - 8, y: y(t) + 4, textAnchor: "end", children: compact(t) })] }, t))), data.map((p, i) => {
                                const cx = padL + slot * i + slot / 2;
                                const h = Math.max(0, y(0) - y(p.value));
                                const x = cx - bw / 2;
                                const r = Math.min(4, bw / 2, h);
                                const yTop = y(0) - h;
                                const path = h <= 0 ? '' : `M${x},${y(0)} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + bw - r} Q${x + bw},${yTop} ${x + bw},${yTop + r} V${y(0)} Z`;
                                return (_jsxs("g", { children: [_jsx("rect", { className: "chart-hit", x: padL + slot * i, y: padT, width: slot, height: innerH, fill: "transparent", tabIndex: 0, role: "img", "aria-label": `${p.label}: ${p.display}`, onPointerEnter: () => setHover(i), onPointerLeave: () => setHover(null), onFocus: () => setHover(i), onBlur: () => setHover(null) }), path && _jsx("path", { className: "chart-bar", d: path, pointerEvents: "none", style: { opacity: hover != null && hover !== i ? 0.55 : 1 } }), i === maxIdx && h > 0 && hover == null && (_jsx("text", { className: "chart-axis", x: cx, y: yTop - 6, textAnchor: "middle", style: { fill: 'var(--ink)', fontWeight: 600 }, children: p.display })), (i % every === 0 || i === data.length - 1) && (_jsx("text", { className: "chart-axis", x: cx, y: height - 6, textAnchor: "middle", children: p.short ?? p.label }))] }, i));
                            })] })), empty && emptyText && _jsx("p", { className: "absolute inset-0 grid place-items-center text-sm text-muted", children: emptyText }), hover != null && data[hover] && width > 0 && (_jsxs("div", { role: "presentation", className: "pointer-events-none absolute z-10 -translate-x-1/2 rounded-[var(--radius-sm)] border border-line bg-bg px-3 py-2 text-xs shadow-lg", style: { left: Math.min(Math.max(padL + slot * hover + slot / 2, 60), width - 60), top: Math.max(0, y(data[hover].value) - 58) }, children: [_jsx("p", { className: "num text-sm font-semibold text-ink", children: data[hover].display }), _jsxs("p", { className: "mt-0.5 flex items-center gap-1.5 text-muted", children: [_jsx("span", { className: "inline-block h-0.5 w-3 rounded bg-[var(--chart-1)]" }), data[hover].label] })] }))] }), _jsxs("details", { className: "mt-2 text-xs text-muted", children: [_jsx("summary", { className: "cursor-pointer select-none hover:text-ink", children: tableLabel }), _jsx("div", { className: "mt-2 max-h-56 overflow-auto rounded-[var(--radius-sm)] border border-line", children: _jsx("table", { className: "atable", children: _jsx("tbody", { children: data.map((p, i) => _jsxs("tr", { children: [_jsx("td", { children: p.label }), _jsx("td", { className: "num text-end", children: p.display })] }, i)) }) }) })] })] }));
}
/** Ranked horizontal bars (one hue), value at the tip, name in the row label. */
export function BarList({ rows, emptyText }) {
    const max = Math.max(0, ...rows.map((r) => r.value));
    if (!rows.length || max <= 0)
        return _jsx("p", { className: "py-6 text-center text-sm text-muted", children: emptyText });
    return (_jsx("ul", { className: "space-y-3", children: rows.map((r, i) => (_jsxs("li", { className: "grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,11rem)_1fr]", title: `${r.label}: ${r.display}`, children: [_jsx("span", { className: "truncate text-ink-soft", children: r.label }), _jsxs("span", { className: "flex items-center gap-2", dir: "ltr", children: [_jsx("span", { className: "h-3 rounded-e-[4px] bg-[var(--chart-1)]", style: { width: `${Math.max(1.5, (r.value / max) * 78)}%` }, "aria-hidden": true }), _jsx("span", { className: "num shrink-0 font-medium text-ink", children: r.display })] })] }, i))) }));
}
