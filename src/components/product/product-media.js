import { jsx as _jsx } from "react/jsx-runtime";
import Image from '@/lib/compat/image';
import { mediaUrl } from '@/lib/env';
import { ProductVisual } from './product-visual';
/** Real photo when uploaded, otherwise the art-directed illustration. */
export function ProductMedia({ image, visual, alt, sizes, priority, className = '', variant = 'card' }) {
    const src = mediaUrl(image);
    if (src)
        return _jsx(Image, { src: src, alt: alt, fill: true, sizes: sizes, priority: priority, className: `object-cover ${className}` });
    return _jsx(ProductVisual, { visual: visual, label: alt, size: variant, className: `absolute inset-0 h-full w-full ${className}` });
}
