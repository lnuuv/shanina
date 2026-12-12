'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { ProductMedia } from './product-media';
import { useVariantImage } from './variant-image';
export function ProductGallery({ images, visual, alt, label }) {
    // The chosen size's own photo (if it has one) leads; picking another size starts from it again.
    const variantImage = useVariantImage()?.image ?? null;
    const [sel, setSel] = useState({ for: variantImage, i: 0 });
    const i = sel.for === variantImage ? sel.i : 0;
    const setI = (n) => setSel({ for: variantImage, i: n });
    const ordered = variantImage ? [variantImage, ...images.filter((x) => x !== variantImage)] : images;
    const list = ordered.length ? ordered : [null];
    return (_jsxs("div", { className: "space-y-3", role: "group", "aria-label": label, children: [_jsx("div", { className: "relative aspect-square max-h-[52svh] w-full overflow-hidden rounded-[var(--radius-xl)] bg-surface-2 md:max-h-none", children: _jsx(ProductMedia, { image: list[i], visual: visual, alt: alt, sizes: "(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 520px", priority: true, variant: "hero" }) }), list.length > 1 && (_jsx("div", { className: "flex gap-3 overflow-x-auto scrollbar-none", children: list.map((src, n) => (_jsx("button", { type: "button", onClick: () => setI(n), "aria-current": n === i, "aria-label": `${alt} ${n + 1}`, className: `relative h-20 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-surface-2 ring-offset-2 ring-offset-bg transition ${n === i ? 'ring-2 ring-brand' : 'opacity-70 hover:opacity-100'}`, children: _jsx(ProductMedia, { image: src, visual: visual, alt: "", sizes: "64px", variant: "thumb" }) }, n))) }))] }));
}
